"""
How the folk move. A clip says where the body, the hands and the feet are at a few moments (or all along, a walk); the limbs are bent to
reach there, and capes, robes, plumes and braids are swung by it. All of it in the measure of who moves, so a clip fits every build.

What a pose says (`BASE`): turns are (forward, to the left, leaning to the left) in degrees; places are (outward, forward, up).
- `hip` how far the hips are from where they rest, in legs; `hipr`, `spn`, `cst`, `nck`, `hed` the turns of the body, up from the hips; `jaw`
- `rh`, `lh` a hand from its shoulder, in arms, as the chest is turned; `rw`, `lw` which way up what it holds points; `re`, `le` which way
  its edge does (left out: on from the forearm); `rp`, `lp` where the elbow goes; `rfree`, `lfree` 1: an empty hand, straight on from its arm
- `grip` 1: the left hand is on what the right one holds, `at` metres (on from the hand, up) along it
- `lf`, `rf` a foot from where it rests, in legs; `lfr`, `rfr` its turn (heel up, outward, rolled); `lk`, `rk` its knee outward
"""
import math
import numpy as np
from mathutils import Matrix, Quaternion, Vector

FPS = 30
D = math.radians
BASE = dict(hip=(0, 0, -0.03), hipr=(0, 0, 0), spn=(0, 0, 0), cst=(0, 0, 0), nck=(0, 0, 0), hed=(0, 0, 0), jaw=(0,),
	rh=(0.30, 0.18, -0.90), lh=(0.30, 0.18, -0.90), rw=(0, 1, 0.1), lw=(0, 1, 0.1), re=(0, 0, 0), le=(0, 0, 0), rp=(0.45, -0.8, -0.3), lp=(0.45, -0.8, -0.3), rfree=(1,), lfree=(1,),
	grip=(0,), at=(0, 0.3), rsh=(0, 0), lsh=(0, 0), lf=(0, 0, 0), rf=(0, 0, 0), lfr=(0, 8, 0), rfr=(0, 8, 0), lk=(0.15,), rk=(0.15,))

def turn(t): return Quaternion((0, 0, 1), D(t[1])) @ Quaternion((0, 1, 0), D(t[2])) @ Quaternion((1, 0, 0), D(t[0]))
def frame(a, b):
	a = a.normalized(); b = (b - a * b.dot(a)).normalized()
	return Matrix((a, b, a.cross(b))).transposed()
def add(a, b, k=1.0): return tuple(x + y * k for x, y in zip(a, b))
def smooth(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)

# joints no pose tells of: what hangs in them is held, or put where it goes by the clip itself (`Clip.loose`)
PLACED = ('handslot', 'backslot', 'hipslot', 'slot')

class Clip:
	"""`fn(t)` → a pose, over `BASE` and the actor's own. `hit`: the second the blow lands; `speed`: metres a second its feet cover"""
	def __init__(self, name, long, fn, loop=False, hit=None, speed=0.0, wind=0.0, marks=()):
		self.name, self.long, self.fn, self.loop, self.hit, self.speed, self.wind, self.marks = name, long, fn, loop, hit, speed, wind, list(marks); self.fps = FPS; self.drops, self.loose = {}, {}
		# (what leaves the hand in it: `nocked`; `sizes`: joint → how big it is at every frame)
		self.leaves, self.sizes = None, {}

	def bake(self, actor):
		rig, steps = actor.rig, max(2, round(self.long * self.fps))
		self.long = steps / self.fps
		sub = 2 * FPS // self.fps
		tell = getattr(actor, 'told', None) or (lambda clip, t: clip.fn(t)); at = lambda i: actor.pose(tell(self, (i / (steps * sub)) * self.long))
		poses = [at(i) for i in range(steps * sub + (0 if self.loop else 1))]
		swing = Swing(rig, self.wind)
		out = []
		if self.loop:
			for _ in range(60): swing.step(*poses[0])
			for lap in range(3 if self.long < 9 else 2):
				for i, p in enumerate(poses):
					turns = swing.step(*p)
					if lap == (2 if self.long < 9 else 1) and i % sub == 0: out.append((p, turns))
			out.append(out[0])
			# (the lap closes: what the last laps still differ by is spread over it)
		else:
			for _ in range(90): swing.step(*poses[0])
			for i, p in enumerate(poses):
				turns = swing.step(*p)
				if i % sub == 0: out.append((p, turns))
		# (what he held falls by itself: `fallen`)
		if self.drops: import fallen; self.loose = fallen.drop(rig, [p for p, _ in out], self.drops, 1 / self.fps)
		if self.leaves: self.leaves(self, [p for p, _ in out])
		self.frames = []
		for (world, place), turns in out:
			world = {**world, **turns}
			local = {}
			for name in rig.names:
				parent = rig.joints[name][0]
				if name.startswith(PLACED): local[name] = rig.turns.get(name, Quaternion()); continue
				local[name] = (world[parent].inverted() @ world[name]) if parent else world[name]
			self.frames.append((local, place['hips'] - rig['root']))
		return self

	def written(self, put, names, gl):
		"""The animation as the file has it: a turn a joint a frame, in shorts, and where the hips are"""
		count = len(self.frames)
		times = put(np.arange(count, dtype='<f4') / self.fps, 'SCALAR', 5126, span=True)
		ends = put(np.array([0, self.long], '<f4'), 'SCALAR', 5126, span=True)
		channels, samplers, size = [], [], 0
		def track(joint, path, values, kind, component, normalized):
			nonlocal size
			still = bool((values == values[0]).all())
			v = values[:1].repeat(2, 0) if still else values
			samplers.append({'input': ends if still else times, 'output': put(v, kind, component, None, normalized), 'interpolation': 'LINEAR'}); size += v.nbytes
			channels.append({'sampler': len(samplers) - 1, 'target': {'node': names.index(joint), 'path': path}})
		for joint in names:
			if joint == 'root' or joint.startswith(PLACED): continue
			q, last = [], None
			for local, _ in self.frames:
				t = local[joint].normalized()
				if last and t.dot(last) < 0: t = -t
				q.append(gl(t)); last = t
			track(joint, 'rotation', np.round(np.array(q) * 32767).astype('<i2'), 'VEC4', 5122, True)
		for joint, said in self.loose.items():
			q, last = [], None
			for t, _ in said:
				t = t.normalized()
				if last and t.dot(last) < 0: t = -t
				q.append(gl(t)); last = t
			track(joint, 'rotation', np.round(np.array(q) * 32767).astype('<i2'), 'VEC4', 5122, True); track(joint, 'translation', np.array([(p.x, p.z, -p.y) for _, p in said], '<f4').round(5), 'VEC3', 5126, False)
		for joint, sizes in self.sizes.items(): track(joint, 'scale', np.repeat(np.array(sizes, '<f4')[:, None], 3, 1).round(4), 'VEC3', 5126, False)
		track('hips', 'translation', np.array([(p.x, p.z, -p.y) for _, p in self.frames], '<f4').round(5), 'VEC3', 5126, False)
		return {'name': self.name, 'channels': channels, 'samplers': samplers, 'extras': {'bytes': size}}

class Actor:
	"""Who moves: a rig, and how it stands (what its poses are said over)"""
	def __init__(self, rig, **base): self.rig, self.base = rig, {**BASE, **base}

	def pose(self, said):
		rig, c = self.rig, {**self.base, **said}
		world, place = {'root': Quaternion()}, {'root': Vector()}
		def go(name, parent, q=None):
			world[name] = world[parent] @ q if q else world[parent].copy()
			place[name] = place[parent] + world[parent] @ (rig[name] - rig[parent])
		h = c['hip']; go('hips', 'root', turn(c['hipr'])); place['hips'] += Vector((h[0], -h[1], h[2])) * rig.leg
		go('spine', 'hips', turn(c['spn'])); go('chest', 'spine', turn(c['cst'])); go('neck', 'chest', turn(c['nck'])); go('head', 'neck', turn(c['hed']))
		go('jaw', 'head', Quaternion((1, 0, 0), D(c['jaw'][0])))
		chest = world['chest']
		for s, x, k in (('.r', -1, 'r'), ('.l', 1, 'l')):
			sh = c[k + 'sh']; go('shoulder' + s, 'chest', Quaternion((0, 0, 1), D(-x * sh[0])) @ Quaternion((0, 1, 0), D(-x * sh[1])))
			go('upperarm' + s, 'shoulder' + s)
			way = lambda v: chest @ Vector((x * v[0], -v[1], v[2]))
			a = place['upperarm' + s]
			to = a + way(c[k + 'h']) * rig.arm
			up, edge = way(c[k + 'w']), way(c[k + 'e'])
			g = max(0.0, min(1.0, c['grip'][0])) if k == 'l' else 0
			if g > 0:
				# (on what the right hand holds)
				hold = self.held
				spot = hold[0] + hold[1] * c['at'][1] + hold[2] * c['at'][0]
				up2 = hold[1]
				# where the wrist is for the slot to be there: back along the arm that reaches it
				toward = (spot - a).normalized(); e2 = (toward - up2 * toward.dot(up2)).normalized()
				q2 = frame(up2, e2) @ self.slot(s).transposed()
				wrist = spot - q2 @ (rig['handslot' + s] - rig['hand' + s])
				to = to.lerp(wrist, g); up = up.lerp(up2, g) if up.dot(up2) > -0.9 else up2; edge = edge.lerp(e2, g) if g < 1 else e2
			q1, q2, end, along = self.bend(a, to, way(c[k + 'p']), 'upperarm' + s, 'lowerarm' + s, 'hand' + s)
			world['upperarm' + s], world['lowerarm' + s] = q1, q2
			place['lowerarm' + s] = a + q1 @ (rig['lowerarm' + s] - rig['upperarm' + s]); place['hand' + s] = end
			free = max(0.0, min(1.0, c[k + 'free'][0] * (1 - g)))
			if edge.length < 0.05: edge = along
			if abs(edge.normalized().dot(up.normalized())) > 0.995: edge = edge + Vector((0.05, 0.05, 0.1))
			held = (frame(up, edge) @ self.slot(s).transposed()).to_quaternion()
			world['hand' + s] = held.slerp(q2, free) if held.dot(q2) > 0 else held.slerp(-q2, free)
			place['handslot' + s] = end + world['hand' + s] @ (rig['handslot' + s] - rig['hand' + s])
			world['handslot' + s] = world['hand' + s].copy()
			if k == 'r':
				m = world['hand.r'].to_matrix() @ self.slot('.r')
				self.held = (place['handslot.r'].copy(), m.col[0].copy(), m.col[1].copy())
			f, fr = c[k + 'f'], c[k + 'fr']
			go('upperleg' + s, 'hips')
			ankle, toe = rig['foot' + s], rig['toes' + s]
			q = Quaternion((0, 0, 1), D(x * fr[1])) @ Quaternion((0, 1, 0), D(x * fr[2])) @ Quaternion((1, 0, 0), D(fr[0]))
			pivot = Vector((ankle.x, toe.y, 0.01)) if fr[0] > 0 else Vector((ankle.x, ankle.y + 0.05, 0))
			flat = Quaternion((0, 0, 1), D(x * fr[1]))
			to = ankle + flat @ (pivot - ankle) + q @ (ankle - pivot) + Vector((x * f[0], -f[1], f[2])) * rig.leg
			pole = Quaternion((0, 0, 1), D(x * fr[1] * 0.6)) @ Vector((x * c[k + 'k'][0], -1, 0.15))
			q1, q2, end, _ = self.bend(place['upperleg' + s], to, world['hips'] @ pole if abs(c['hipr'][0]) > 40 else pole, 'upperleg' + s, 'lowerleg' + s, 'foot' + s)
			world['upperleg' + s], world['lowerleg' + s], world['foot' + s] = q1, q2, q
			place['lowerleg' + s] = place['upperleg' + s] + q1 @ (rig['lowerleg' + s] - rig['upperleg' + s]); place['foot' + s] = end
			go('toes' + s, 'foot' + s, Quaternion((1, 0, 0), D(-max(0, min(fr[0], 45)) * 0.9)))
		for name in getattr(rig, 'extra', ()): go(name, rig.joints[name][0], turn(c.get(name, (0, 0, 0))))
		return world, place

	def slot(self, s):
		"""How a hand lies at rest: up what it holds, and on from the forearm"""
		way, back = self.rig.ways[s]
		up = Vector((0, -1, 0)); return frame(up, way)

	def bend(self, a, to, pole, one, two, end):
		rig = self.rig
		u0, l0 = rig[two] - rig[one], rig[end] - rig[two]
		p, q = u0.length, l0.length
		way = to - a; far = way.length
		way = way.normalized() if far > 1e-6 else Vector((0, 0, -1))
		most = p + q
		# (it eases into straight, not snaps)
		if far > most * 0.96: far = most * (0.96 + 0.038 * (1 - math.exp(-(far / most - 0.96) / 0.038)))
		far = max(far, abs(p - q) + 0.02, most * 0.25)
		side = pole - way * pole.dot(way)
		side = side.normalized() if side.length > 1e-4 else way.orthogonal().normalized()
		along = (p * p - q * q + far * far) / (2 * far); off = math.sqrt(max(p * p - along * along, 0))
		joint = a + way * along + side * off; goal = a + way * far
		hinge0, hinge = u0.cross(l0).normalized(), -way.cross(side).normalized()
		u, l = joint - a, goal - joint
		q1 = (frame(u, hinge) @ frame(u0, hinge0).transposed()).to_quaternion()
		q2 = (frame(l, hinge) @ frame(l0, hinge0).transposed()).to_quaternion()
		return q1, q2, goal, l.normalized()

class Swing:
	"""What hangs, swung: points on strings that keep their length and lean to their shape, out of the way of the body and the legs"""
	def __init__(self, rig, wind=0.0):
		self.rig, self.wind, self.chains = rig, wind, []
		for c in rig.chains:
			pts = [rig[j] for j in c['joints']] + [rig.end(c['joints'][-1])]
			self.chains.append(dict(c, rest=pts, parent=rig.joints[c['joints'][0]][0], now=None, old=None))

	def step(self, world, place):
		rig, turns = self.rig, {}
		legs, real, shank = [], getattr(rig, 'trunk', None), getattr(rig, 'shank', None) or {}
		for s in ('.l', '.r') if 'upperleg.l' in place else ():
			for a, b, r in (('upperleg', 'lowerleg', 0.115), ('lowerleg', 'foot', 0.085)):
				p, q = place[a + s], place[b + s]; wide = shank.get(a, [r] * 5)
				legs += [(p.lerp(q, i / 4), wide[i]) for i in range(5)]
		spine = [(place['hips'].copy(), 0.15), (place['spine'], 0.145), (place['chest'], 0.15), (place['chest'].lerp(place['neck'], 0.6), 0.155)] if 'upperleg.l' in place and not real else [(place[j] + world[j] @ (Vector(at) - rig[j]), r) for j, at, r in getattr(rig, 'lumps', ())]
		def clear(p, by):
			"""Out of the trunk, the way it is out of it nearest: worked out as it stood when it was made"""
			for j in ('chest', 'spine', 'hips'):
				o = rig[j] + world[j].inverted() @ (p - place[j])
				if o.z >= rig[j].z - 0.02 or j == 'hips': break
			if not real[0][0] - by < o.z < real[-1][0] + by * 0.5: return p
			i = min(max(int((o.z - real[0][0]) / (real[1][0] - real[0][0])), 0), len(real) - 2); t = min(max((o.z - real[i][0]) / (real[1][0] - real[0][0]), 0), 1); w, f, b, y = (m + (n - m) * t for m, n in zip(real[i][1:], real[i + 1][1:]))
			x, d = o.x / (w + by), (o.y - y) / ((b if o.y > y else f) + by); far = math.hypot(x, d)
			if far >= 1: return p
			if far < 1e-4: x, d, far = 0, 1, 1
			return place[j] + world[j] @ (Vector((x / far * (w + by), y + d / far * ((b if d > 0 else f) + by), o.z)) - rig[j])
		for c in self.chains:
			q, o = world[c['parent']], place[c['parent']]
			rest = [o + q @ (p - rig[c['parent']]) for p in c['rest']]
			if c['now'] is None: c['now'], c['old'] = [p.copy() for p in rest], [p.copy() for p in rest]
			now, old = c['now'], c['old']
			way = {'f': Vector((0, -1, 0)), 'b': Vector((0, 1, 0)), 'l': Vector((1, 0, 0)), 'r': Vector((-1, 0, 0))}.get(c['name'].split('.')[-1]) if '.' in c['name'] and c['parent'] == 'hips' else None
			if way is not None: way = q @ way; way.z = 0; way = way.normalized()
			# (what hangs is told from the ground: the way its wearer looks is all it has of how he stands, unless he lies)
			ahead = q @ Vector((0, -1, 0)); level = Quaternion((0, 0, 1), math.atan2(ahead.x, -ahead.y)); hang = c['hang'] * (1 if c['drop'] > 0.8 else min(max(((q @ Vector((0, 0, 1))).z - 0.2) / 0.4, 0), 1))
			now[0] = rest[0]; last = q.copy()
			for i in range(1, len(now)):
				move = (now[i] - old[i]) * c['loose']
				if move.length > 0.13: move = move.normalized() * 0.13
				old[i] = now[i].copy()
				p = now[i] + move + Vector((0, self.wind * 0.00052 * c['weight'], -0.00272 * c['weight']))
				span = c['rest'][i] - c['rest'][i - 1]; lean = last @ span
				if hang: lean = lean.lerp((level @ span).lerp(Vector((0, 0, -span.length)), c['drop']), hang)
				p = p.lerp(now[i - 1] + lean, c['stiff'] * (1.0 if i > 1 else 1.6))
				if way is not None:
					need = max([(leg - place['hips']).dot(way) + r + 0.030 for leg, r in legs if abs(leg.z - p.z) < 0.13] or [-9])
					have = (p - place['hips']).dot(way)
					if have < need: p = p + way * (need - have)
				elif c['parent'] in ('chest', 'spine', 'hips'):
					for spot, r in spine + (legs if c['name'].startswith('cape') or c['drop'] > 0.8 else []):
						off = p - spot; r = r + c['thick']
						if off.length < r: p = spot + (off.normalized() if off.length > 1e-5 else Vector((0, 1, 0))) * r
				if real and c['parent'] in ('chest', 'spine', 'hips', 'head', 'neck'):
					p = clear(p, c['thick'] + 0.015)
					# (nor what is between two joints)
					mid = now[i - 1].lerp(p, 0.5); p = p + (clear(mid, c['thick'] + 0.005) - mid) * 1.4
				# (a cape flies out behind, never up over the head)
				if c['name'].startswith('cape'): p.z = min(p.z, now[i - 1].z + span.length * 0.12)
				if p.z < 0.03: p.z = 0.03
				p = now[i - 1] + (p - now[i - 1]).normalized() * span.length
				now[i] = p
				rigid = last @ span
				last = rigid.rotation_difference(p - now[i - 1]) @ last
				turns[c['joints'][i - 1]] = last.copy()
		return turns

# ------------------------------------------------------------------ saying a clip

def keys(*said, loop=None):
	"""Moments: (second, pose). Each thing said eases from one moment it is said at to the next, and stays where it was last; `loop` seconds go round"""
	tracks = {}
	for t, pose in said:
		for k, v in pose.items(): tracks.setdefault(k, []).append((t, v if isinstance(v, tuple) else (v,)))
	made = {}
	for k, points in tracks.items():
		points.sort(key=lambda p: p[0])
		if loop: points = [(t - loop, v) for t, v in points] + points + [(t + loop, v) for t, v in points]
		ts = [t for t, _ in points]; vs = np.array([v for _, v in points], float)
		n = len(ts); slope = np.zeros_like(vs)
		if n > 2:
			d = np.array([(vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]) for i in range(n - 1)])
			for i in range(1, n - 1):
				a, b = d[i - 1], d[i]; ha, hb = ts[i] - ts[i - 1], ts[i + 1] - ts[i]
				w1, w2 = 2 * hb + ha, hb + 2 * ha
				with np.errstate(divide='ignore', invalid='ignore'): m = (w1 + w2) / (w1 / a + w2 / b)
				slope[i] = np.where(a * b > 0, np.nan_to_num(m), 0)
		made[k] = (ts, vs, slope)
	def fn(t):
		out = {}
		for k, (ts, vs, slope) in made.items():
			if t <= ts[0]: out[k] = tuple(vs[0]); continue
			if t >= ts[-1]: out[k] = tuple(vs[-1]); continue
			i = max(j for j in range(len(ts)) if ts[j] <= t); i = min(i, len(ts) - 2)
			h = ts[i + 1] - ts[i]; s = (t - ts[i]) / h
			a, b, c, d = (1 + 2 * s) * (1 - s) ** 2, s * (1 - s) ** 2, s * s * (3 - 2 * s), s * s * (s - 1)
			out[k] = tuple(a * vs[i] + b * h * slope[i] + c * vs[i + 1] + d * h * slope[i + 1])
		return out
	return fn

def over(fn, more):
	"""A pose with something laid over it: `more(t, pose)` → what changes"""
	def both(t):
		pose = fn(t); return {**pose, **more(t, pose)}
	return both

def gait(actor, long, reach, stand=0.6, lift=0.16, bounce=0.03, crouch=0.05, lean=6, sway=5, twist=8, arms=0.25, wide=0.0, heel=30, kick=0.0, limp=0.0, roll=3, hands=True):
	"""A walk or a run: a lap of two steps. `reach`: how far a step goes, in legs; `stand`: how much of the lap a foot is down"""
	b = actor.base
	def foot(p):
		p %= 1.0
		if p < stand:
			q = p / stand; fwd = reach * (0.5 - q)
			pitch = -16 * max(0, 1 - q / 0.16) + heel * smooth((q - 0.62) / 0.38)
			return fwd, 0.0, pitch
		q = (p - stand) / (1 - stand)
		e = q - math.sin(2 * math.pi * q) / (2 * math.pi) * 0.75
		up = math.sin(math.pi * q ** 0.8) ** 1.15
		return reach * (-0.5 + e), lift * up + kick * math.sin(math.pi * min(1, q * 1.6)) ** 2 * (1 if q < 0.62 else 0), heel * (1 - smooth(q / 0.55)) + 22 * kick * 4 * math.sin(math.pi * min(1, q * 1.5)) - 16 * smooth((q - 0.6) / 0.4)
	def fn(t):
		p = t / long; out = {}
		lf, rf = foot(p), foot(p + 0.5)
		out['lf'] = (b['lf'][0] * 0 + wide, lf[0], lf[1]); out['rf'] = (wide, rf[0], rf[1] * (1 - limp))
		out['lfr'] = (lf[2], b['lfr'][1] * 0.6, 0); out['rfr'] = (rf[2], b['rfr'][1] * 0.6, 0)
		s1, c1 = math.sin(math.tau * p), math.cos(math.tau * p); two = math.cos(2 * math.tau * (p - stand * 0.24))
		out['hip'] = (sway * 0.004 * math.sin(math.tau * (p + 0.05)), 0.02, -crouch - bounce * two - limp * 0.05 * max(0, s1))
		out['hipr'] = add(b['hipr'], (lean * 0.45, -twist * c1 , roll * math.sin(math.tau * (p + 0.02))))
		out['spn'] = add(b['spn'], (lean * 0.3, twist * 0.7 * c1, -roll * 0.6 * s1)); out['cst'] = add(b['cst'], (lean * 0.25 + 1.5 * two, twist * 1.25 * math.cos(math.tau * (p - 0.03)), -roll * 0.5 * s1))
		out['hed'] = add(b['hed'], (-lean * 0.7 - 2.0 * math.cos(2 * math.tau * (p - stand * 0.3)), -twist * 0.9 * c1, 0))
		if hands:
			a = arms * math.cos(math.tau * (p - 0.04))
			out['rh'] = add(b['rh'], (0.02, a, 0.35 * abs(a) + 0.03 * two)); out['lh'] = add(b['lh'], (0.02, -a, 0.35 * abs(a) + 0.03 * two))
		return out
	speed = reach * actor.rig.leg / (stand * long)
	return fn, speed
