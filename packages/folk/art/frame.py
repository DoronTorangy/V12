"""What does not stand on two legs: engines on wheels, beasts, what flies. Each has joints of its own (`Frame`), said in metres, and its poses say each by
its name (`Puppet`); legs of theirs are bent to where their feet are. Painted, blended and hung with cloth as the folk are"""
import math
import numpy as np
from mathutils import Quaternion, Vector
from brush import ease
from beast import *
from model import Model
from motion import Actor, Clip, add, keys, over, smooth, turn
from rig import Rig

class Frame(Rig):
	def __init__(self, tall): self.joints, self.ends, self.chains, self.turns, self.legs, self.ways = {'root': (None, Vector((0, 0, 0)))}, {'root': Vector((0, 0, .1)), 'head': Vector((0, 0, tall))}, [], {}, {}, {}
	def put(self, name, parent, at, end, both=False):
		"""A joint (`both`: said for the left, and again on the right)"""
		for s, x in ((('.l', 1), ('.r', -1)) if both else (('', 1),)): own = parent + s if both and parent + '.l' in self.joints else parent; self.joints[name + s] = (own, Vector((at[0] * x, at[1], at[2]))); self.ends[name + s] = Vector((end[0] * x, end[1], end[2]))
	def limb(self, name, parent, hip, knee, foot, toe, pole):
		"""A leg on either side: `pole` −1: its joint goes to the front, 1: to the back"""
		self.put(name + 'u', parent, hip, knee, True); self.put(name + 'd', name + 'u', knee, foot, True); self.put(name + 'f', name + 'd', foot, toe, True)
		for s in ('.l', '.r'): self.legs[name + s] = tuple(name + q + s for q in 'udf') + (pole,)

class Puppet(Actor):
	def __init__(self, rig, **base): self.rig, self.base = rig, base
	def pose(self, said):
		rig, c = self.rig, {**self.base, **said}; world, place = {'root': Quaternion()}, {'root': Vector()}; swung = {j for q in rig.chains for j in q['joints']}; bent = {j for q in rig.legs.values() for j in q[:3]}
		for name, (parent, at) in rig.joints.items():
			if parent is None or name in swung or name in bent: continue
			world[name] = world[parent] @ turn((*c.get(name, ()), 0, 0, 0)[:3]); place[name] = place[parent] + world[parent] @ (at - rig[parent])
			if name == 'hips': h = c.get('hip', (0, 0, 0)); place[name] += Vector((h[0], -h[1], h[2]))
		for leg, (one, two, end, pole) in rig.legs.items():
			parent = rig.joints[one][0]; a = place[parent] + world[parent] @ (rig[one] - rig[parent]); x = 1 if leg.endswith('.l') else -1; f = c.get(leg, (0, 0, 0)); fr = c.get(leg + 'r', (0, 0, 0)); loose = c.get('loose', (0,))[0]; to = rig[end] + Vector((x * f[0], -f[1], f[2])); to = to.lerp(place['hips'] + world['hips'] @ (to - rig['hips']), loose); way = Vector((x * .05, pole, 0)).lerp(world['hips'] @ Vector((x * .05, pole, 0)), loose)
			q1, q2, at, _ = self.bend(a, to, way, one, two, end); world[one], world[two] = q1, q2; foot = turn((fr[0], x * fr[1], x * fr[2])); world[end] = foot.slerp(world['hips'] @ foot, loose); place[one], place[two], place[end] = a, a + q1 @ (rig[two] - rig[one]), at
		return world, place

class Thing(Kin):
	def __init__(self, name, tall, size=1024): self.rig = Frame(tall); self.m = Model(name, self.rig, size); self.m.dry = STATE['dry']; self.known = {} ; self.woman = False
	def tube(self, pts, table, paint, bones, sides=9, lines=8, front=None, mirror=False, fine=1.0, share=None, square=2.0, both=False, team=False, extra=None, off=None, inside=None):
		if front is None: d = unit(np.asarray(pts[-1], 'f8') - np.asarray(pts[0], 'f8')); front = (0, 0, 1) if abs(d[2]) < .9 else (0, -1, 0)
		return self.m.surf(tube(pts, [r if len(r) == 3 else (r[0], r[1], r[1]) for r in table], front, extra, square), sides, lines, paint, bones, mirror=mirror, fine=fine, share=share, both=both, team=team, off=off, inside=inside)
	def egg(self, at, r, paint, bones, **more): return egg(self, at, r, paint, bones, heads=False, **more)
	def board(self, outline, thick, paint, bones, x=0.0, mirror=False, axes=((0, -1, 0), (0, 0, 1)), at=None, **more):
		"""Cut out of a plank that stands along the way it faces: the outline in (forward, up)"""
		self.m.poly(outline, thick, paint, bones, at=at or (x, 0, 0), axes=axes, mirror=mirror, **more)
	def wheel(self, bone, R, wide, face, n=22, fine=1.3, share='wheel', hub=.20):
		"""Turned about its axle: `face(c, r, a)`: painted by how far out (0 to 1) and which way round (0 to 1). Its back is its face again"""
		o = V(*self.rig[bone + '.l']); prof = np.array([(1.50, .0), (1.50, hub * .6), (1.05, hub), (.60, hub * 1.15), (.42, hub * 1.7), (.42, .74), (.80, .80), (.92, .97), (.80, 1.0), (-.80, 1.0), (-.92, .97), (-.80, .80), (-.42, .74), (-.42, .0)]); t = np.linspace(0, 1, len(prof))
		def fn(u, v): a = np.asarray(u, 'f8') * math.tau; x, r = np.interp(v, t, prof[:, 0]) * wide / 2, np.interp(v, t, prof[:, 1]) * R; return o + np.stack([x + 0 * a, -np.sin(a) * r, np.cos(a) * r], -1)
		def paint(c): r = np.interp(c.v, t, prof[:, 1]); c.flat(); face(c, r, c.u); c.lay((.40, .34, .46), span(np.abs(r - .77), .05, .0) * .8 * (np.abs(c.v - .5) < .42), 'times')
		self.m.surf(fn, n, list(t), paint, bone + '.l', mirror=True, fine=fine, share=share, off=tuple(o), wide=math.tau * R * .8, tall=R * 2.4)
Kin.egg, Kin.tube = Thing.egg, Thing.tube
JOINTS = (('fore', 0.0), ('foremid', .30), ('foretip', .58), ('forefinger', .82))
def pane(o, reach, lead, trail, sweep_, lift, bow=.035, ripple=.035, fingers=5):
	"""A wing held out flat from `o`: how far it reaches before and behind its bone at even steps along it, how far back it sweeps, how much it
	lifts. `fn.bones`: what of each place goes with which joint of it (`wingbones`)"""
	f = lambda t, v: np.interp(v, np.linspace(0, 1, 60), np.interp(np.linspace(0, 1, 60), np.linspace(0, 1, len(t)), t))
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); s = u * 2 - 1; v = v * (1 - ripple * np.abs(np.sin(u * math.pi * fingers)) * (v > .5)); return np.stack([o[0] + reach * v * (1 - .05 * s ** 2), o[1] + sweep_ * v ** 1.3 + np.where(s < 0, s * f(lead, v), s * f(trail, v)) + 0 * v, o[2] + lift * np.sin(v * 2.4) + bow * (1 - s ** 2) * np.sin(v * math.pi)], -1)
	fn.along = lambda v: (o[0] + reach * v, o[1] + sweep_ * v ** 1.3, o[2] + lift * math.sin(v * 2.4))
	def bones(p):
		p = np.asarray(p, 'f8'); v = np.clip((p[:, 0] - o[0]) / reach, 0, 1); s = np.clip((p[:, 1] - o[1] - sweep_ * v ** 1.3) / np.maximum(f(trail, v), .05), 0, 1); k = lambda c: (lambda t: t * t * (3 - 2 * t))(np.clip((v - c + .13) / .26, 0, 1)); g = [np.ones_like(v)] + [k(c) for _, c in JOINTS[1:]]; w = [g[i] - (g[i + 1] if i < 3 else 0) for i in range(4)]; back = s ** 1.4 * .85; inner = np.clip((.62 - v) / .3, 0, 1)
		out = {n + '.l': w[i] * (1 - back) for i, (n, _) in enumerate(JOINTS)}; out['foretrail.l'] = back * inner; out['tiptrail.l'] = back * (1 - inner); return out
	fn.bones = bones; return fn
def wingbones(r, wing, trail):
	"""Shoulder, elbow, wrist and the last of its fingers along a wing (`pane`), and two that carry its hind edge, `trail` behind them"""
	at = [wing.along(c) for _, c in JOINTS] + [wing.along(1.0)]
	for i, (n, _) in enumerate(JOINTS): r.put(n, 'hips' if i == 0 else JOINTS[i - 1][0], at[i], at[i + 1], True)
	for n, parent, v in (('foretrail', 'fore', .22), ('tiptrail', 'foretip', .70)): x, y, z = wing.along(v); r.put(n, parent, (x, y + trail * .25, z), (x, y + trail, z), True)

class Winged(Puppet):
	"""Said by the shoulder alone (`fore`: about, back, up): the rest of a wing comes after it, each joint later than the one before, folds on
	the way up and opens on the way down, and its hind edge gives to the air. `lag`: seconds from joint to joint; `fold`, `twist`, `trail`: degrees"""
	def __init__(self, rig, lag=.05, fold=20, twist=8, trail=20, fast=300, **base): super().__init__(rig, **base); self.way = lag, fold, twist, trail, fast
	def told(self, clip, t):
		lag, fold, twist, trail, fast = self.way; back = lambda d: clip.fn((t - d) % clip.long if clip.loop else max(t - d, 0)); then = [back(i * lag) for i in range(4)]; before = back(.034); out = dict(then[0]); z = (0, 0, 0); bend = lambda v: 40 * math.tanh(v / 40)
		for s, x in (('.l', 1), ('.r', -1)):
			up = [-x * p.get('fore' + s, z)[2] for p in then]; tip = [-x * p.get('foretip' + s, z)[2] for p in then]; n = math.tanh((up[0] + x * before.get('fore' + s, z)[2]) / .034 / fast); shut = fold * max(n, 0) ** .8; a = then[0].get('fore' + s, z)
			out['fore' + s] = (a[0] - n * twist, a[1] + x * shut * .55, a[2])
			out['foremid' + s] = (-n * twist * .5, -x * shut * 1.0, -x * bend((up[1] - up[0]) * .75 + tip[1] * .35 + shut * .25))
			out['foretip' + s] = (-n * twist * .6, x * shut * 1.45, -x * bend((up[2] - up[1]) * .85 + tip[2] * .40 - shut * .45))
			out['forefinger' + s] = (-n * twist * .6, x * shut * .55, -x * bend((up[3] - up[2]) * .95 + tip[3] * .45 - shut * .30))
			out['foretrail' + s] = (-n * trail * .7, 0, 0); out['tiptrail' + s] = (-n * trail, 0, 0)
			if 'hind' + s in then[1]: out['hind' + s] = then[1]['hind' + s]
		return out
def spokes(c, r, a, n, wide, R):
	"""How far each place is from the nearest of `n` spokes, less half its width (metres)"""
	return np.abs(np.mod(a * n, 1) - .5) / n * math.tau * r * R - wide / 2

# ------------------------------------------------------------------ how they move
def rolling(rig, wheels, far=2.64, run=1.15, walk=2.0, shake=1.0, shot='Ranged_2H_Shoot', fire=None, idle=None, long=1.5, hit=.40, wreck=None):
	"""An engine on wheels (`wheels`: joint → its radius): it trundles, rocks, throws and falls apart"""
	a = Puppet(rig); near = {w: round(far / (math.tau * R) * 8) / 8 for w, R in wheels.items()}; both = lambda d: {w + s: (v, 0, 0) for w, v in d.items() for s in ('.l', '.r')}
	def go(lap):
		def fn(t): p = t / lap; w = math.tau * p; return {**both({k: 360 * n * p for k, n in near.items()}), 'hip': (0.006 * math.sin(w * 3), 0, shake * (.010 * math.sin(w * 4) + .006 * math.sin(w * 7 + 1))), 'hips': (shake * 1.1 * math.sin(w * 4 + 1), shake * .5 * math.sin(w * 2), shake * 1.3 * math.sin(w * 3))}
		return fn
	rest = lambda t: {'hip': (0, 0, .004 * math.sin(t / 4 * math.tau)), 'hips': (.4 * math.sin(t / 4 * math.tau), 0, .3 * math.sin(t / 4 * math.tau + 1))}
	jolt = Clip('Hit_A', .5, keys((0, dict(hip=(0, 0, 0), hips=(0, 0, 0))), (.07, dict(hip=(.02, -.05, .02), hips=(-4, 3, 4))), (.18, dict(hip=(-.01, -.02, 0), hips=(2, -1, -3))), (.32, dict(hip=(0, 0, 0), hips=(-1, 0, 1))), (.5, dict(hip=(0, 0, 0), hips=(0, 0, 0)))))
	return a, [Clip('Idle_A', 4.0, over(rest, idle) if idle else rest, True), Clip('Running_A', run, go(run), True, speed=far / run, wind=far / run), Clip('Walking_A', walk, go(walk), True, speed=far / walk, wind=far / walk), jolt, Clip(shot, long, fire(a, both), hit=hit), Clip('Death_A', 1.7, wreck(a, both))]

def four_legged(rig, stride=1.35, heavy=False, low=.66, lap=.62):
	"""A beast on four legs: it walks foot by foot, gallops in bounds, and strikes with its brow. `heavy`: one that never bounds, hardly rears, and dies where it stands, sinking by `low`"""
	a = Puppet(rig, neck=(0, 0, 0), head=(0, 0, 0)); LEGS = ('fore.l', 'fore.r', 'hind.l', 'hind.r')
	def step(p, reach, stand, lift):
		p %= 1.0
		if p < stand: q = p / stand; return reach * (.5 - q), 0.0, 24 * smooth((q - .7) / .3)
		q = (p - stand) / (1 - stand); return reach * (-.5 + q - math.sin(2 * math.pi * q) / (2 * math.pi) * .7), lift * math.sin(math.pi * q ** .85), 58 * math.sin(math.pi * min(1, q * 1.15)) * (1 - q) + 24 * (1 - smooth(q / .3))
	def go(lap, phases, reach, stand, lift, body):
		def fn(t):
			p = t / lap; out = {}
			for leg, ph in zip(LEGS, phases): f, u, r = step(p + ph, reach, stand, lift); out[leg] = (0, f, u); out[leg + 'r'] = (r, 0, 0)
			return {**out, **body(p)}
		return fn
	s = lambda p, k=1, o=0.0: math.sin(math.tau * (p * k + o))
	stroll = lambda p: dict(hip=(.012 * s(p), 0, -.03 + .014 * s(p, 2, .1)), hips=(1.2 * s(p, 2), 0, 2.2 * s(p)), chest=(0, 3 * s(p, 1, .2), -1.5 * s(p)), neck=(3 * s(p, 2, .05), 2 * s(p), 0), head=(-2 * s(p, 2, .1), 0, 0))
	bound = lambda p: dict(hip=(0, 0, -.05 + .11 * s(p, 1, .30)), hips=(9 * s(p, 1, .05), 0, 0), chest=(-7 * s(p, 1, .15), 0, 0), neck=(10 + 9 * s(p, 1, -.05), 0, 0), head=(4 - 8 * s(p, 1, .0), 0, 0))
	def rest(t):
		p = t / 5.0; look = smooth((t - 1.2) / .35) * (1 - smooth((t - 2.5) / .4)); graze = smooth((t - 3.0) / .4) * (1 - smooth((t - 4.4) / .45)); paw = smooth((t - 1.6) / .15) * (1 - smooth((t - 2.3) / .2)); k = max(0, math.sin((t - 1.6) * 18)) * paw
		return {'hip': (0, 0, .010 * s(p, 2)), 'chest': (.8 * s(p, 2), 3 * look, 0), 'neck': (2 * s(p, 2, .1) + 14 * graze, 14 * look, 0), 'head': (3 * s(p, 2, .2) + 8 * graze, 12 * look, 8 * look), 'jaw': (7 * graze * max(0, math.sin(t * 13)),), 'fore.r': (0, .05 * paw - .16 * k, .09 * paw * (1 - k)), 'fore.rr': (40 * paw, 0, 0), 'tail': (0, 14 * math.sin(t * 5) * (1 - look), 0)}
	z = {**{l: (0, 0, 0) for l in LEGS}, **{l + 'r': (0, 0, 0) for l in LEGS}, 'hip': (0, 0, 0), 'hips': (0, 0, 0), 'chest': (0, 0, 0), 'neck': (0, 0, 0), 'head': (0, 0, 0), 'jaw': (0, 0, 0), 'loose': (0,)}
	up = {'hip': (0, -.20, .16), 'hips': (-24, 0, 0), 'chest': (-8, 0, 0), 'neck': (-14, 0, 0), 'head': (30, 0, 0), 'fore.l': (0, .10, .55), 'fore.r': (0, .22, .46), 'fore.lr': (70, 0, 0), 'fore.rr': (60, 0, 0), 'jaw': (14, 0, 0)}
	if heavy: up = {k: tuple(x * .42 for x in v) for k, v in up.items()}
	down = {'hip': (0, .42, -.10), 'hips': (12, 0, 0), 'chest': (10, 0, 0), 'neck': (30, 0, 0), 'head': (26, 0, 0), 'fore.l': (.04, .46, 0), 'fore.r': (.04, .40, 0), 'fore.lr': (0, 0, 0), 'fore.rr': (0, 0, 0), 'hind.l': (0, .10, 0), 'hind.r': (0, .02, 0), 'hind.lr': (18, 0, 0), 'hind.rr': (24, 0, 0), 'jaw': (0, 0, 0)}
	butt = Clip('Melee_1H_Attack_Chop', 1.35, keys((0, z), (.30, up), (.37, {**up, 'hips': (-26, 0, 0)}), (.48, down), (.56, {**down, 'neck': (36, 0, 0), 'hip': (0, .46, -.13)}), (.86, {**down, 'neck': (33, 0, 0), 'hip': (0, .45, -.13)}), (1.12, {'fore.l': (0, .16, .08), 'hind.r': (0, .06, .04)}), (1.35, z)), hit=.48)
	toss = Clip('Melee_1H_Attack_Slice_Diagonal', 1.15, keys((0, z), (.24, {'hip': (0, -.12, -.06), 'hips': (5, 0, 0), 'chest': (6, -14, 0), 'neck': (34, -22, 0), 'head': (18, -8, -18)}), (.36, {'hip': (0, .22, -.02), 'hips': (-4, 0, 0), 'chest': (-6, 14, 0), 'neck': (-20, 26, 0), 'head': (-8, 14, 26), 'fore.l': (.03, .24, 0), 'jaw': (16, 0, 0)}), (.66, {'neck': (-16, 28, 0), 'fore.l': (.03, .24, 0), 'chest': (-5, 15, 0)}), (.90, {'fore.l': (0, .10, .07)}), (1.15, z)), hit=.36)
	flinch = Clip('Hit_A', .5, keys((0, z), (.09, {'hip': (0, -.08, -.04), 'hips': (-3, 0, 3), 'neck': (-14, 10, 0), 'head': (-10, 12, 8), 'jaw': (18, 0, 0)}), (.5, z)))
	side = {'hip': (.30, 0, -low), 'hips': (0, 6, 84), 'chest': (0, 6, 0), 'neck': (14, 0, 0), 'head': (6, 10, 0), 'loose': (1,), 'fore.l': (-.02, .22, .16), 'fore.r': (0, .05, .10), 'hind.l': (0, -.06, .16), 'hind.r': (0, -.22, .10), 'fore.lr': (40, 0, 0), 'fore.rr': (50, 0, 0), 'hind.lr': (30, 0, 0), 'hind.rr': (30, 0, 0)}
	fall = Clip('Death_A', 1.7, keys((0, z), (.18, {'hip': (0, -.10, -.02), 'hips': (-8, 0, 0), 'neck': (-26, 14, 0), 'head': (-14, 10, 0), 'jaw': (26, 0, 0)}), (.52, {'hip': (.04, .10, -.42), 'hips': (13, 0, 8), 'neck': (20, 0, 0), 'head': (10, 0, 0), 'fore.l': (.05, -.18, 0), 'fore.r': (.05, -.24, 0), 'fore.lr': (60, 0, 0), 'fore.rr': (60, 0, 0), 'loose': (0,)}), (.98, side), (1.10, {**side, 'hip': (.30, 0, .04 - low), 'neck': (4, 0, 0)}), (1.26, side), (1.7, {'neck': (18, 0, 0), 'jaw': (10, 0, 0)})))
	if heavy:
		flat = {'hip': (0, .04, -low), 'hips': (2, 0, 4), 'neck': (30, 8, 0), 'head': (-14, 10, 6), 'fore.l': (.16, .10, 0), 'fore.r': (.16, .02, 0), 'hind.l': (.14, -.10, 0), 'hind.r': (.14, -.04, 0)}
		fall = Clip('Death_A', 1.7, keys((0, z), (.20, {'hip': (0, -.06, .03), 'hips': (-5, 0, 3), 'neck': (-26, 10, 0), 'jaw': (26, 0, 0)}), (.62, {'hip': (.02, .08, -low * .55), 'hips': (8, 0, -5), 'neck': (6, 0, 0), 'fore.l': (.10, -.04, 0), 'fore.r': (.10, -.10, 0)}), (.95, flat), (1.06, {**flat, 'hip': (0, .04, .05 - low)}), (1.20, flat), (1.7, {**flat, 'neck': (34, 10, 0), 'jaw': (10, 0, 0)})))
	rear = Clip('Cheer', 1.7, keys((0, z), (.40, {**up, 'hips': (-34, 0, 0), 'hip': (0, -.24, .22), 'head': (4, 0, 0)}), (.60, {'fore.l': (0, .30, .62), 'fore.r': (0, .06, .56), 'head': (-6, 0, 0)}), (.80, {'fore.l': (0, .08, .56), 'fore.r': (0, .30, .62), 'jaw': (24, 0, 0)}), (1.0, {**up, 'hips': (-32, 0, 0), 'hip': (0, -.22, .20)}), (1.24, {**z, 'hip': (0, .02, -.10), 'neck': (12, 0, 0)}), (1.7, z)))
	r1, r2 = stride * 1.05, stride * .55
	run = Clip('Running_A', lap, go(lap, (0, .5, .75, .25), r1, .60, .14, stroll), True, speed=r1 / (.60 * lap), wind=1.5) if heavy else Clip('Running_A', lap, go(lap, (0, .10, .52, .62), r1, .32, .30, bound), True, speed=r1 / (.32 * lap), wind=3)
	return a, [Clip('Idle_A', 5.0, rest, True), run, Clip('Walking_A', 1.3, go(1.3, (0, .5, .75, .25), r2, .64, .14, stroll), True, speed=r2 / (.64 * 1.3), wind=1), flinch, butt, toss, fall, rear]

def winged(rig, high, kind='bird'):
	"""It hangs in the air on its wings, its body swinging under them. A bird beats deep and folds; a ray runs one slow wave out to its tips; a moth
	flutters, its hind pair after the first"""
	hang, go, wide, mid, bob, tail, way = dict(bird=(1.0, .80, 42, 10, .15, .10, dict(lag=.075, fold=36, twist=12, trail=20, fast=215)), ray=(1.60, 1.10, 30, 6, .07, .55, dict(lag=.150, fold=4, twist=11, trail=17, fast=110)), moth=(.50, .38, 46, 16, .06, .80, dict(lag=.030, fold=9, twist=12, trail=24, fast=560)))[kind]
	a = Winged(rig, **way)
	bird = kind == 'bird'
	def legs(l=(0, 0, 0, 0), r_=None): return {n + s: (v, 0, 0) for s, q in (('.l', l), ('.r', r_ or l)) for n, v in zip(('thigh', 'shank', 'talon', 'toe'), q)} if bird else {}
	def flap(t, beat, wide=wide, mid=mid, ease_=0):
		# (`ease_`: how far it leaves off beating, and sails)
		wide = wide * (1 - .86 * ease_); mid = mid * (1 - ease_) + 9 * ease_
		# (longer on the way down than up)
		p = t / beat * math.tau; r_ = p - .38 * math.cos(p); q = math.sin(r_); v = -(mid + wide * q); out = {}
		for s, x in (('.l', 1), ('.r', -1)): out['fore' + s] = (0, x * (13 if bird else 7) * math.cos(r_) * (1 - .8 * ease_), x * v); out['hind' + s] = (-7 * math.cos(r_ - .5) * (tail if kind != 'moth' else 1), 0, x * -(mid * .4 + wide * tail * math.sin(r_ - .45)))
		return out, q, math.sin(r_ - .85)
	bell = lambda t, at, half: smooth(max(0, 1 - abs(t - at) / half)) if abs(t - at) < half else 0
	def perch(t):
		# (four strokes and a glide, twice over; its legs hang and tread as its weight goes up and down, and once it shuts its claws and screams)
		sail = bell(t, 3.4, 1.1) + .8 * bell(t, 7.0, .9); f, q, l = flap(t, hang, ease_=min(sail, 1)); w = t / 8.0 * math.tau; p = t / hang * math.tau; cry = bell(t, 5.3, .55); look = bell(t, 1.7, .9) - bell(t, 3.6, .9); k = 1 - .6 * sail
		tread = lambda d: (-4 + 13 * k * math.sin(p + d) + 6 * math.sin(w * 2 + d) - 22 * cry, 12 + 15 * k * math.sin(p + d - .9) + 6 * cry, -8 + 14 * k * math.sin(p + d - 1.7), 14 + 9 * math.sin(w * 3 + d) - 34 * cry)
		return {**f, **legs(tread(0), tread(1.5)), 'hip': (.12 * math.sin(w), .06 * math.sin(w * 2), .07 * math.sin(w * 2 + 1) - bob * q * k), 'hips': (-12 + 3 * math.sin(w * 2) + 6 * l * k + 10 * sail - 12 * cry, 7 * math.sin(w), 6 * math.sin(w + 1)), 'neck': (6 - 5 * l * k + 14 * cry, 14 * look, 4 * look), 'head': (8 - 4 * l * k - 26 * cry, 26 * look, 9 * look), 'rump': (9 * math.sin(p - 1.3) * k - 5, 0, 5 * math.sin(w)), 'hind.l': (0, 7 * math.sin(p - 1.6) * k + 8 * cry, 0), 'hind.r': (0, -7 * math.sin(p - 1.6) * k - 8 * cry, 0)}
	def soar(lean, sails):
		long = go * 4
		def fn(t):
			sail = sails * bell(t, long * .86, long * .22) + sails * bell(t + long, long * .86, long * .22); f, q, l = flap(t, go, wide * 1.10, mid * .7, sail); w = t / long * math.tau; p = t / go * math.tau; k = 1 - .7 * sail; trail_ = lambda d: (46 + 5 * k * math.sin(p + d), 34 + 7 * k * math.sin(p + d - .9), 32 + 9 * k * math.sin(p + d - 1.7), 38 + 5 * math.sin(p + d - 2.4))
			return {**f, **legs(trail_(0), trail_(.8)), 'hip': (.04 * math.sin(w), 0, -bob * 1.1 * q * k), 'hips': (lean + 6 * l * k, 3 * math.sin(w), 7 * math.sin(w)), 'neck': (-lean * .35 - 4 * l * k, 0, 0), 'head': (-lean * .4 - 3 * l * k, 0, -4 * math.sin(w)), 'rump': (8 * math.sin(p - 1.3) * k, 0, 0)}
		return fn
	def hover(t): f, q, l = flap(t, hang); w = t / 8.0 * math.tau; return {**f, 'hip': (.12 * math.sin(w), .06 * math.sin(w * 2), .07 * math.sin(w * 2 + 1) - bob * q), 'hips': (6 + 3 * math.sin(w * 2) + 4 * l, 7 * math.sin(w), 6 * math.sin(w + 1)), 'head': (-4 - 4 * l, 14 * math.sin(w + .5), 0)}
	def fly(beats, lean): long = go * beats; return lambda t: (lambda f, q, l, w: {**f, 'hip': (.04 * math.sin(w), 0, -bob * 1.1 * q), 'hips': (lean + 5 * l, 3 * math.sin(w), 6 * math.sin(w)), 'head': (-lean * .7 - 4 * l, 0, 0)})(*flap(t, go, wide * 1.12, mid * .7), t / long * math.tau)
	def sweep(back, up, tip=0): return {n + s: v for s, x in (('.l', 1), ('.r', -1)) for n, v in (('fore', (0, x * back, x * -up)), ('foretip', (0, 0, x * -tip)), ('hind', (0, x * back * .6, x * -up * tail)))}
	z = {'hip': (0, 0, 0), 'hips': (6, 0, 0), 'head': (-4, 0, 0), **sweep(0, 10), **legs((-4, 12, -8, 14)), **({'neck': (4, 0, 0), 'rump': (0, 0, 0)} if bird else {})}
	gust = Clip('Ranged_Magic_Shoot', 1.2, keys((0, z), (.14, {**sweep(8, -30, 10), **legs((10, 26, 0, 24))}), (.32, {'hip': (0, -.24, .20), 'hips': (-34, 0, 0), 'head': (16, 0, 0), **sweep(26, 62, 20), **legs((-46, 20, -20, -34), (-34, 30, -16, -30))}), (.38, {**sweep(28, 66, 22)}), (.48, {'hip': (0, .26, -.02), 'hips': (30, 0, 0), 'head': (-28, 0, 0), **sweep(-46, -18, -24), **legs((-74, -22, -34, -20), (-66, -14, -30, -20))}), (.66, {'hip': (0, .22, -.06), 'hips': (26, 0, 0), **sweep(-52, -26, -8), **legs((-50, 10, 0, 56), (-42, 16, 0, 56))}), (.90, {'hip': (0, .04, .05), 'hips': (4, 0, 0), **sweep(4, 48, 16)}), (1.06, sweep(0, -22, -14)), (1.2, z)), hit=.48)
	hurt = Clip('Hit_A', .5, keys((0, z), (.10, {'hip': (.05, -.14, -.12), 'hips': (-20, 10, 12), 'head': (-14, 0, 0), **sweep(14, 46, 20), **legs((-30, 44, 10, 50), (-14, 50, 10, 50))}), (.26, {'hip': (.02, -.05, -.05), **sweep(0, -30, -20)}), (.5, z)))
	low = .22 - high
	die = Clip('Death_A', 1.9, keys((0, z), (.12, {'hip': (0, -.10, .10), 'hips': (-24, 0, 14), **sweep(20, 58, 30), **legs((-36, 40, 0, -20), (-20, 50, 0, -20))}), (.34, {'hip': (.10, -.12, -.10), 'hips': (10, 40, 30), **sweep(10, 20, -30)}), (.56, {'hip': (.12, -.05, low * .45), 'hips': (30, 110, 20), **sweep(20, 66, 24), **legs((30, 20, 20, 30), (-10, 30, 0, 10))}), (.82, {'hip': (.06, 0, low), 'hips': (14, 170, 12), 'head': (10, 20, 0), **sweep(10, 22, -26), **legs((54, 40, 30, 50), (40, 50, 30, 50))}), (.94, {'hip': (.05, 0, low + .06), **sweep(6, 40, 10)}), (1.10, {'hip': (.05, 0, low), 'hips': (6, 176, 8), **sweep(14, 4, -4)}), (1.34, sweep(16, 16, 6)), (1.6, {**sweep(18, -4, -2), 'head': (16, 26, 0)}), (1.9, {'hips': (4, 176, 6)})))
	return a, [Clip('Idle_A', 8.0, perch if bird else hover, True), Clip('Running_A', go * 4, soar(26, .9) if bird else fly(4, 30), True, speed=3.6, wind=3.6), Clip('Walking_A', go * 4, soar(12, .5) if bird else fly(4, 16), True, speed=1.8, wind=1.8), hurt, gust, die]

def drifting(rig, high):
	"""What hangs under a bag of hot air (`bag`): it bobs, leans into its way, drops what it carries, and comes down as its bag folds over"""
	a = Puppet(rig); s = lambda t, long, k=1, o=0.0: math.sin(math.tau * (t / long * k + o)); z = {'hip': (0, 0, 0), 'hips': (0, 0, 0), 'bag': (0, 0, 0), 'pot': (0, 0, 0)}
	sway = lambda long, lean, much: lambda t: {'hip': (.05 * much * s(t, long), 0, .06 * much * s(t, long, 2, .1)), 'hips': (lean + 2 * much * s(t, long, 2), 4 * much * s(t, long, 1, .2), 3 * much * s(t, long)), 'bag': (-lean * .3 - 3 * much * s(t, long, 2, -.12), 0, -4 * much * s(t, long, 1, -.1)), 'pot': (-lean * .8 - 4 * much * s(t, long, 2, -.2), 0, -3 * much * s(t, long, 1, -.2))}
	drop = Clip('Ranged_2H_Shoot', 1.5, keys((0, z), (.22, {'hip': (0, -.05, -.10), 'hips': (-6, 0, 0), 'pot': (-14, 0, 0)}), (.34, {'hip': (0, -.06, -.12), 'pot': (-20, 0, 0)}), (.46, {'hip': (0, .06, .20), 'hips': (8, 0, 0), 'bag': (-6, 0, 0), 'pot': (52, 0, 0)}), (.62, {'hip': (0, .04, .26), 'pot': (60, 0, 0), 'bag': (5, 0, 0)}), (.95, {'hip': (0, 0, .08), 'pot': (-10, 0, 0), 'bag': (-2, 0, 0)}), (1.2, {'pot': (5, 0, 0)}), (1.5, z)), hit=.46)
	hurt = Clip('Hit_A', .5, keys((0, z), (.10, {'hip': (.05, -.08, -.08), 'hips': (-8, 6, 9), 'bag': (10, 0, -10), 'pot': (12, 0, 0)}), (.28, {'hips': (3, 0, -3), 'bag': (-4, 0, 4)}), (.5, z)))
	down = .30 - high; die = Clip('Death_A', 1.9, keys((0, z), (.16, {'hip': (0, 0, .10), 'hips': (-5, 0, 6), 'bag': (8, 0, 12)}), (.70, {'hip': (.10, .05, down * .55), 'hips': (8, 40, -14), 'bag': (30, 0, 26)}), (1.02, {'hip': (.12, .06, down), 'hips': (10, 62, 16), 'bag': (58, 0, 30), 'pot': (30, 0, 0)}), (1.14, {'hip': (.12, .06, down + .08), 'hips': (6, 64, 10)}), (1.28, {'hip': (.12, .06, down), 'hips': (8, 64, 14), 'bag': (84, 0, 26)}), (1.9, {'bag': (96, 0, 24), 'pot': (24, 0, 0)})))
	return a, [Clip('Idle_A', 4.0, sway(4.0, 0, 1), True), Clip('Running_A', 2.0, sway(2.0, 13, 1), True, speed=3.0, wind=3.0), Clip('Walking_A', 3.0, sway(3.0, 7, 1), True, speed=1.6, wind=1.6), hurt, drop, die]

def creeping(rig, speed=2.5, low=.10):
	"""It has one foot and is never in a hurry: the wave runs along it, its shell rocks on its back, its brow leads"""
	a = Puppet(rig); s = lambda t, long, k=1, o=0.0: math.sin(math.tau * (t / long * k + o)); names = ('hip', 'hips', 'fronts', 'rump', 'shell', 'neck', 'head'); z = {n: (0, 0, 0) for n in names}
	def go(long): return lambda t: {'hip': (0, .05 * s(t, long), .025 + .025 * s(t, long, 1, .25)), 'hips': (2.5 * s(t, long, 1, .1), 0, 1.5 * s(t, long, 1)), 'fronts': (7 * s(t, long, 1, .30), 0, 0), 'rump': (-8 * s(t, long, 1, .05), 0, 0), 'shell': (5 * s(t, long, 1, -.10), 0, 5 * s(t, long, 1, .1)), 'neck': (6 + 6 * s(t, long, 1, .2), 3 * s(t, long), 0), 'head': (-6 * s(t, long, 1, .1), 0, 0)}
	def rest(t): look = smooth((t - 1.0) / .6) * (1 - smooth((t - 2.6) / .6)); return {'shell': (1.5 * s(t, 5), 0, 1.2 * s(t, 5, 1, .3)), 'fronts': (1.5 * s(t, 5, 2), 0, 0), 'neck': (3 * s(t, 5), 20 * look - 5 * s(t, 5), 0), 'head': (2 * s(t, 5, 2), 10 * look, 6 * look)}
	hurt = Clip('Hit_A', .5, keys((0, z), (.10, {'hip': (0, -.08, 0), 'shell': (-6, 0, 7), 'neck': (44, 0, 0), 'head': (24, 0, 0)}), (.5, z)))
	throw = Clip('Ranged_2H_Shoot', 1.6, keys((0, z), (.28, {'hip': (0, .04, -.03), 'shell': (22, 0, 0), 'neck': (26, 0, 0), 'head': (12, 0, 0), 'rump': (-6, 0, 0)}), (.38, {'shell': (25, 0, 0)}), (.48, {'hip': (0, -.14, .02), 'shell': (-24, 0, 0), 'neck': (-14, 0, 0), 'fronts': (-9, 0, 0), 'head': (-10, 0, 0)}), (.60, {'hip': (0, -.18, 0), 'shell': (-28, 0, 0)}), (.86, {'shell': (8, 0, 0), 'neck': (6, 0, 0), 'fronts': (0, 0, 0)}), (1.08, {'shell': (-4, 0, 0)}), (1.6, z)), hit=.48)
	die = Clip('Death_A', 1.8, keys((0, z), (.18, {'hip': (0, -.08, .03), 'shell': (-14, 0, 8), 'neck': (-28, 0, 0), 'head': (-16, 0, 0)}), (.66, {'hip': (0, .02, -low), 'shell': (10, 0, -26), 'neck': (38, 14, 0), 'head': (22, 0, 0), 'fronts': (8, 0, 0)}), (.84, {'shell': (10, 0, -20)}), (1.02, {'shell': (11, 0, -28)}), (1.8, {'hip': (0, .02, -low), 'neck': (46, 18, 0), 'head': (26, 8, 10), 'rump': (6, 0, 0)})))
	return a, [Clip('Idle_A', 5.0, rest, True), Clip('Running_A', .9, go(.9), True, speed=speed, wind=1), Clip('Walking_A', 1.6, go(1.6), True, speed=speed * .5, wind=.6), hurt, throw, die]
