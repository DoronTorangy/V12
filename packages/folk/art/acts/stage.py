"""
A fight of two or more, made in one place: the stage. It is in metres of the rigs: `east`, `south` (toward the camera that looks north) and `up`
from its middle. Every fighter has one long track of moments on one clock, and what two of them do to each other is said once, as a point both
their weapons pass through; hands, feet and the turning to one another follow from it.

	stage = Stage()
	her, him = stage.fighter('ashka', person, foe='him'), stage.fighter('him', other, size=1.15, foe='ashka')
	her.at(0, 2.4, 0).at(1.2, 1.0, 0, 'in')             # where they stand: seconds, east, south, how they get there
	her.do(.9, HIGH).do(1.2, CUT, 'in')                 # poses, over the one before: only what is said changes
	stage.clash(1.2, (.1, 0, 1.5), her=(.8, .1, .6), him=(-.7, .1, .7))

Feet are never said: each stays where it stands until the body has gone too far from it, and steps after it, one at a time. While a fighter
`slides` they plough along; in the `air` they hang from the hips.
"""
import math
from mathutils import Quaternion, Vector
from motion import D, Clip, add, smooth
from .player import SIDES, upright

TICK = 1 / 60
EASES = {
	'soft': smooth,
	'line': lambda t: t,
	'in': lambda t: t ** 2.4,
	'out': lambda t: 1 - (1 - t) ** 2.4,
	# (a blow: it hangs, and then it is there)
	'blow': lambda t: .06 * t + .94 * t ** 3.4,
	'over': lambda t: 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
}
# the hips go first, then the chest, the hands last: so much sooner than what is said, in seconds
LEADS = dict(hip=.05, hipr=.05, spn=.035, cst=.02, hed=.045, nck=.04)
# these are directions with a length: between two of them they go round, not through
ROUND = ('rh', 'lh', 'rw', 'lw')


def round_(a, b, t):
	"""From one place about a shoulder to another, on the arc between them"""
	p, q = Vector(a), Vector(b)
	if p.length < 1e-4 or q.length < 1e-4 or p.angle(q) > 3.0: return tuple(x + (y - x) * t for x, y in zip(a, b))
	way = p.normalized().slerp(q.normalized(), t)
	return tuple(way * (p.length + (q.length - p.length) * t))


class Track:
	"""One value told at moments. `quick`: a move takes no longer than that; before it, it is left as it was"""
	def __init__(self, first, quick=1e9): self.keys, self.quick = [(-1e9, first, 'soft')], quick

	def put(self, t, value, ease):
		assert t >= self.keys[-1][0] - 1e-6, f'told out of order at {t}: after {self.keys[-1][0]}'
		if self.keys[-1][0] < -1e8: self.keys.append((max(t - .5, 0) if t > 0 else 0, self.keys[-1][1], 'soft'))
		self.keys.append((t, value, ease))

	def at(self, t, arcs=False):
		keys = self.keys
		low, high = 0, len(keys)
		while high - low > 1:
			middle = (low + high) // 2
			if keys[middle][0] <= t: low = middle
			else: high = middle
		if low + 1 >= len(keys): return keys[low][1]
		(a, one, _), (b, two, ease) = keys[low], keys[low + 1]
		if a < -1e8 or one == two: return one if a >= -1e8 else (two if t >= b else one)
		a = max(a, b - self.quick)
		k = EASES[ease](max(t - a, 0) / max(b - a, 1e-6))
		return round_(one, two, k) if arcs else tuple(x + (y - x) * k for x, y in zip(one, two))


class Fighter:
	def __init__(self, stage, name, person, size, foe):
		self.stage, self.name, self.person, self.size, self.foe = stage, name, person, size, [(-1e9, foe)]
		self.rig = person.player.rig
		self.base = person.player.base
		self.where, self.turned, self.lift = Track((0, 0)), Track((0,)), Track((0,))
		self.tracks, self.holds, self.jolts = {}, [], []
		self.slidings, self.airs, self.stills = [], [], []
		self.known, self.cache = None, {}

	# ------------------------------------------------------------ what is said
	def at(self, t, east, south, ease='soft'):
		self.where.put(t, (east, south), ease)
		return self

	def turn(self, t, degrees, ease='soft'):
		"""So far to the left of who they face"""
		self.turned.put(t, (degrees,), ease)
		return self

	def up(self, t, metres, ease='soft'):
		self.lift.put(t, (metres,), ease)
		return self

	def faces(self, t, who):
		"""From then on they face somebody, or a place (east, south)"""
		self.foe.append((t, who))
		return self

	def do(self, t, *poses, ease='soft', **more):
		"""By then, this: `None` is as they stand by nature"""
		said = {}
		for pose in (*poses, more):
			if isinstance(pose, str): ease = pose
			else: said.update(pose)
		for key, value in said.items():
			first = self.natural(key, value)
			if key not in self.tracks: self.tracks[key] = Track(first, 1.5)
			self.tracks[key].put(t, first if value is None else value if isinstance(value, tuple) else (value,), ease)
		return self

	def same(self, t, **said):
		"""From this moment on told otherwise, and seen the same: a turn of 360 degrees is none"""
		for key, value in said.items(): self.tracks[key].put(t, value, 'line')
		return self

	def natural(self, key, like=None):
		if key in self.base: return self.base[key]
		return (0,) * (len(like) if isinstance(like, tuple) else 3)

	def slides(self, a, b):
		self.slidings.append((a, b))
		return self

	def air(self, a, b):
		self.airs.append((a, b))
		return self

	def still(self, a, b):
		"""The feet are left where they are: who lies, kneels, crawls"""
		self.stills.append((a, b))
		return self

	def jolt(self, t, much=1.0, side=0.0, from_=None):
		"""What a blow leaves in a body: it gives, and comes back, and trembles"""
		self.jolts.append((t, much, side))
		return self

	def hand(self, a, b, where, k='l', into=.14, out=.18, point=None):
		"""A hand is at a place of the stage for a while: a point, or `lambda t: point`"""
		self.holds.append(dict(a=a, b=b, into=into, out=out, k=k, where=where if callable(where) else (lambda t, p=where: p), point=point if point is None or callable(point) else (lambda t, p=point: p)))
		return self

	# ------------------------------------------------------------ where they are
	def root(self, t):
		"""Where they stand, on the rigs' ground, and which way they are turned (degrees to the left of -y)"""
		east, south = self.where.at(t)
		return Vector((-east, south, self.lift.at(t)[0]))

	def aim(self, t):
		who = next(foe for at, foe in reversed(self.foe) if at <= t)
		there = self.stage.fighters[who].root(t) if isinstance(who, str) else Vector((-who[0], who[1], 0))
		way = there - self.root(t)
		return math.degrees(math.atan2(way.x, -way.y))

	def prepare(self, long):
		"""Which way they face and where their feet are, all along, tick by tick"""
		ticks = int(long / TICK) + 2
		self.way, self.feet = [], []
		way = self.aim(0)
		rig, leg = self.rig, self.rig.leg
		homes = {}
		for s, k, x in SIDES: homes[k] = (Vector((rig['foot' + s].x, rig['foot' + s].y, 0)), x)
		def home(k, t, way):
			rest, x = homes[k]
			f = self.value(k + 'f', t)
			local = (rest + Vector((x * f[0], -f[1], 0)) * leg) * self.size
			at = self.root(t)
			return Vector((at.x, at.y, 0)) + upright(way) @ local
		def facing(t, way):
			"""The turn is made as fast as a body turns"""
			by = (self.aim(t) - way + 180) % 360 - 180
			return way + max(-520 * TICK, min(520 * TICK, by * min(1, TICK * 14)))
		foot = {}
		total = lambda t: way + self.turned.at(t)[0]
		for k in 'lr': foot[k] = dict(at=home(k, 0, total(0)), way=total(0), step=None)
		for i in range(ticks):
			t = i * TICK
			way = facing(t, way)
			now = total(t)
			self.way.append(now)
			inside = lambda spans: any(a <= t < b for a, b in spans)
			sliding, flying, still = inside(self.slidings), inside(self.airs), inside(self.stills)
			speed = (self.root(t + .05) - self.root(t - .05)).length / .1
			told = {}
			for k in 'lr':
				one, other = foot[k], foot['r' if k == 'l' else 'l']
				goal = home(k, t, now)
				heel = 0
				high = 0
				if flying:
					one.update(at=goal, way=now, step=None)
					high = self.lift.at(t)[0]
					heel = 24
				elif sliding:
					one['step'] = None
					# (it is dragged: a little behind where it would stand)
					one['at'] = one['at'].lerp(goal, min(1, TICK * 16))
					one['way'] += ((now - one['way'] + 180) % 360 - 180) * TICK * 6
					heel = -9 if (self.root(t + .05) - self.root(t)).dot(upright(now) @ Vector((0, -1, 0))) < 0 else 6
				elif still: one['step'] = None
				elif one['step']:
					a, b, start, began = one['step']
					q = (t - a) / (b - a)
					end = home(k, b, now + (total(b) - total(t)))
					if q >= 1: one.update(at=end, way=now, step=None)
					else:
						e = smooth(q)
						one['at'], one['way'] = start.lerp(end, e), began + ((now - began + 180) % 360 - 180) * e
						far = (end - start).length
						high = math.sin(math.pi * q) ** .8 * min(.05 + far * .16, .26) * self.size
						heel = 42 * math.sin(math.pi * min(q * 1.5, 1)) * min(far / .5, 1) - 14 * smooth((q - .62) / .38) * min(far / .7, 1)
				else:
					long_ = min(.34, max(.17, .36 - speed * .055))
					ahead = home(k, t + long_ * .55, now)
					off = (ahead - one['at']).length / self.size
					turned = abs((now - one['way'] + 180) % 360 - 180)
					free = other['step'] is None or (speed > 2.4 and (t - other['step'][0]) > (other['step'][1] - other['step'][0]) * .5)
					worse = off >= (home('r' if k == 'l' else 'l', t + long_ * .55, now) - other['at']).length / self.size - .02
					if free and (off > .17 or turned > 34) and (worse or other['step']): one['step'] = (t, t + long_, one['at'].copy(), one['way'])
				told[k] = (one['at'].copy(), one['way'], high, heel)
			self.feet.append(told)
		self.known = long

	# ------------------------------------------------------------ how they are
	def value(self, key, t):
		track = self.tracks.get(key)
		return track.at(t + LEADS.get(key, 0), key in ROUND) if track else self.natural(key)

	def pose(self, t):
		"""(turns, places) of every joint on the stage"""
		key = round(t * 240)
		if key in self.cache: return self.cache[key]
		rig, leg, size = self.rig, self.rig.leg, self.size
		i = min(int(t / TICK + 1e-6), len(self.way) - 2)
		k_ = min(max(t / TICK - i, 0), 1)
		way = self.way[i] + (self.way[i + 1] - self.way[i]) * k_
		at = self.root(t)
		pose = {name: track.at(t + LEADS.get(name, 0), name in ROUND) for name, track in self.tracks.items()}
		for name, value in list(pose.items()):
			if name in ('smile',) and isinstance(value, tuple) and len(value) == 1: pose[name] = value
		# ---- the feet, from the stage into how he sees them
		back = upright(-way)
		one, two = self.feet[i], self.feet[i + 1]
		for s, k, x in SIDES:
			(p, a, high, heel), (q, b, high2, heel2) = one[k], two[k]
			spot = p.lerp(q, k_)
			local = back @ (spot - Vector((at.x, at.y, 0))) / size
			rest = rig['foot' + s]
			lifted = (high + (high2 - high) * k_ - at.z) / size
			pose[k + 'f'] = (x * (local.x - rest.x) / leg, -(local.y - rest.y) / leg, lifted / leg + self.value(k + 'f', t)[2])
			out = ((a + ((b - a + 180) % 360 - 180) * k_) - way + 180) % 360 - 180
			said = self.value(k + 'fr', t)
			pose[k + 'fr'] = (said[0] + heel + (heel2 - heel) * k_, said[1] + x * out, said[2])
		# ---- what blows have left in him, and his breath
		give = [0, 0, 0]
		for when, much, side in self.jolts:
			if t < when: continue
			s = t - when
			ring = math.exp(-s * 7.5) * math.sin(min(s * 22, 60)) * much
			give[0] -= ring * 11
			give[1] += ring * 9 * side
			give[2] += ring * .05
		tired = self.value('tired', t)[0] if 'tired' in self.tracks else .4
		air = math.sin(t * (2.2 + tired * 4.4)) * (.8 + tired * 2.2)
		base = lambda name: pose.get(name, self.natural(name))
		pose['cst'] = add(base('cst'), (give[0] - air * .8, give[1], 0))
		pose['spn'] = add(base('spn'), (give[0] * .4 + air * .3, 0, 0))
		pose['hed'] = add(base('hed'), (-give[0] * .9 + air * .5, -give[1] * .6 + 1.5 * math.sin(t * 1.7), 0))
		pose['hip'] = add(base('hip'), (0, -abs(give[2]) * .6, -abs(give[2]) * .5))
		for k in 'rl': pose[k + 'sh'] = add(base(k + 'sh')[:2], (0, air * 1.2))
		# ---- hands that are somewhere
		into = lambda p: back @ (Vector((-p[0], p[1], p[2])) - at) / size
		for hold in self.holds:
			if not hold['a'] - hold['into'] < t < hold['b'] + hold['out']: continue
			much = 1.0
			if t < hold['a']: much = smooth((t - hold['a'] + hold['into']) / hold['into']) ** 1.5
			elif t > hold['b']: much = 1 - smooth((t - hold['b']) / hold['out'])
			k = hold['k']
			inner = min(max(t, hold['a']), hold['b'])
			spot = into(hold['where'](inner))
			pose[k + 'world'] = (much, spot.x, -spot.y, spot.z)
			free = pose.get(k + 'free', self.natural(k + 'free'))[0]
			if hold['point']: pose[k + 'free'] = (free * (1 - much),)
			if hold['point']:
				way_ = hold['point'](inner)
				way_ = back @ Vector((-way_[0], way_[1], way_[2]))
				if k == 'r': pose['rpoint'] = (much, -way_.x, -way_.y, way_.z)
		if at.z > .02: pose['floor'] = (0,)
		pose.pop('tired', None)
		world, place = self.person.player.pose(pose)
		q = upright(way)
		made = ({name: q @ turn for name, turn in world.items()}, {name: at + q @ (spot * size) for name, spot in place.items()})
		made[0]['root'] = Quaternion()
		self.cache[key] = made
		return made

	def grip(self, t, along=0.0):
		"""A point on what the right hand holds, so far from the fist, on the stage as it is said there"""
		world, place = self.pose(t)
		m = world['hand.r'].to_matrix() @ self.person.player.actor.slot('.r')
		p = place['handslot.r'] + m.col[0] * along * self.size
		return (-p.x, p.y, p.z)

	def joint(self, t, name, off=(0, 0, 0)):
		world, place = self.pose(t)
		p = place[name] + world[name] @ (Vector(off) * self.size)
		return (-p.x, p.y, p.z)


class Stage:
	def __init__(self): self.fighters, self.told, self.checks = {}, [], []

	def fighter(self, name, person, size=1.0, foe=None):
		self.fighters[name] = Fighter(self, name, person, size, foe)
		return self.fighters[name]

	def tell(self, t, what, at=None, much=1.0, **more):
		"""Something the film answers: sparks, blood, a sound, skulls that jump"""
		self.told.append(dict(t=round(t, 3), what=what, at=at, much=much, **more))

	def over(self, name, t, joint, off=(0, 0, 0)):
		"""A place on somebody's body as it will be at a second: worked out once all is told"""
		return lambda: self.fighters[name].joint(t, joint, off)

	def clash(self, t, at, hold=.07, much=1.0, into=.10, out=.16, what='clash', **ways):
		"""
		Weapons meet at a point: for each who has one in it, which way his points there and how far from his fist it is met:
		`her=((east, south, up), .8)`. Held for `hold` seconds; a point and ways may be `lambda t:` for a lock that moves
		"""
		point = at if callable(at) else (lambda _, p=at: p)
		for name, (way, far) in ways.items():
			who = self.fighters[name]
			aims = way if callable(way) else (lambda _, w=way: w)
			def fist(s, aims=aims, far=far, who=who):
				w, p = Vector(aims(s)).normalized(), point(s)
				return tuple(a - b * far * who.size for a, b in zip(p, w))
			who.hand(t, t + hold, fist, 'r', into, out, aims)
			if hold < .5: who.jolt(t, much)
			self.checks.append((t, name, far, point))
		self.tell(t, what, point(t), much, hold=round(hold, 3), who=list(ways))

	def prepare(self, long):
		for who in self.fighters.values(): who.prepare(long)

	def events(self):
		"""What was told, in order, with its places"""
		said = []
		for one in sorted(self.told, key=lambda one: one['t']):
			at = one['at']() if callable(one['at']) else one['at']
			said.append({k: v for k, v in dict(one, at=at and [round(v, 3) for v in at]).items() if v is not None})
		return said

	def missed(self):
		"""How far from where they should meet the weapons are, and hands from what they hold"""
		for t, name, far, point in self.checks:
			got, want = self.fighters[name].grip(t + .02, far), point(t + .02)
			off = math.dist(got, want)
			if off > .06:
				who = self.fighters[name]
				hold = next(hold for hold in who.holds if hold['a'] == t and hold['k'] == 'r')
				fist, way = Vector(who.grip(t + .02, 0)), (Vector(got) - Vector(who.grip(t + .02, 0))).normalized()
				wanted = Vector(hold['where'](t + .02))
				far = (wanted - Vector(who.joint(t + .02, 'upperarm.r'))).length / who.size / who.rig.arm
				print(f'MISS {t:7.2f} {name:8} by {off:.2f} m: the fist by {(fist - wanted).length:.2f} ({far:.2f} arms from the shoulder), turned {math.degrees(way.angle(Vector(hold["point"](t)))):.0f} degrees; by', tuple(round(b - a, 2) for a, b in zip(got, want)))


class OnStage:
	"""One of the fighters as `Clip.bake` wants an actor: his pose at a second, in his own rig's measure"""
	def __init__(self, fighter): self.fighter, self.rig = fighter, fighter.rig

	def pose(self, t):
		world, place = self.fighter.pose(t)
		by = 1 / self.fighter.size
		return world, {name: spot * by for name, spot in place.items()}


def clip_of(fighter, name, a, b): return Clip(name, b - a, lambda t: a + t)
