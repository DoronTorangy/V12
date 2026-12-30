"""Those who are a person to the waist and a beast below it: their own legs are there and nothing hangs on them; what they stand on is more legs,
each set down where it was and bent to reach it (`rig.legs`), so whatever the body does above, the feet stay under it"""
import math
from mathutils import Quaternion, Vector
from motion import *

def limb(rig, name, parent, hip, knee, foot, toe, pole):
	"""A leg on either side. `pole`: the way its joint goes, on the left"""
	if not hasattr(rig, 'legs'): rig.legs = {}
	for s, x in (('.l', 1), ('.r', -1)):
		for q, p, at, end in (('u', parent, hip, knee), ('d', name + 'u' + s, knee, foot), ('f', name + 'd' + s, foot, toe)): rig.joints[name + q + s] = (p, Vector((at[0] * x, at[1], at[2]))); rig.ends[name + q + s] = Vector((end[0] * x, end[1], end[2]))
		rig.legs[name + s] = tuple(name + q + s for q in 'udf') + (Vector((pole[0] * x, pole[1], pole[2])),)

class Many(Actor):
	def pose(self, said):
		rig, c = self.rig, {**self.base, **said}; world, place = super().pose(said)
		for leg, (one, two, end, pole) in rig.legs.items():
			parent = rig.joints[one][0]; a = place[parent] + world[parent] @ (rig[one] - rig[parent]); x = 1 if leg.endswith('.l') else -1; f, fr, loose = c.get(leg, (0, 0, 0)), c.get(leg + 'r', (0, 0, 0)), c.get('loose', (0,))[0]
			to = rig[end] + Vector((x * f[0], -f[1], f[2])); to = to.lerp(place['hips'] + world['hips'] @ (to - rig['hips']), loose); way = pole.lerp(world['hips'] @ pole, loose)
			q1, q2, at, _ = self.bend(a, to, way, one, two, end); world[one], world[two] = q1, q2; foot = turn((fr[0], x * fr[1], x * fr[2])); world[end] = foot.slerp(world['hips'] @ foot, loose); place[one], place[two], place[end] = a, a + q1 @ (rig[two] - rig[one]), at
		return world, place

def step(p, reach, stand, lift, heel=1.0):
	p %= 1.0
	if p < stand: q = p / stand; return reach * (.5 - q), 0.0, 24 * heel * smooth((q - .7) / .3)
	q = (p - stand) / (1 - stand); return reach * (-.5 + q - math.sin(2 * math.pi * q) / (2 * math.pi) * .7), lift * math.sin(math.pi * q ** .85), heel * (58 * math.sin(math.pi * min(1, q * 1.15)) * (1 - q) + 24 * (1 - smooth(q / .3)))

def stands(way, run, walk, death, calm=.30, raised=None):
	"""A person's way of fighting on another's legs. `run`, `walk`: (a lap, {leg: its phase}, reach, how much of the lap it is down, how high it lifts, its
	heel, how the body goes (p → what is added)). `raised`: what the legs do as blows land: clip → t → pose"""
	a, clips = way; a = Many(a.rig, **a.base); b = a.base; out = []
	def calmed(fn):
		def f(t):
			p = fn(t); r = p.get('hipr', b['hipr']); s = p.get('spn', b['spn']); h = p.get('hip', b['hip']); k = 1 - calm
			return {**p, 'hipr': tuple(x * calm for x in r), 'spn': add(s, (r[0] * k, r[1] * k, r[2] * k)), 'hip': (h[0] * .7, h[1] * .75, h[2] * .8)}
		return f
	for c in clips:
		if c.name in ('Running_A', 'Walking_A'):
			lap, phases, reach, stand, lift, heel, body = run if c.name == 'Running_A' else walk; was, one = c.fn, c.long
			def go(t, was=was, one=one, lap=lap, phases=phases, reach=reach, stand=stand, lift=lift, heel=heel, body=body):
				p = t / lap; q = was(p * one); o = {k: q[k] for k in ('cst', 'hed', 'rh', 'lh') if k in q}; o['spn'] = add(b['spn'], (6 if reach > 1 else 2, 0, 0)); o['hip'], o['hipr'] = b['hip'], tuple(x * calm for x in b['hipr'])
				for leg, ph in phases.items(): f, u, r = step(p + ph, reach, stand, lift, heel); o[leg] = (0, f, u); o[leg + 'r'] = (r, 0, 0)
				for k, v in body(p).items(): o[k] = add(o.get(k, b.get(k, (0, 0, 0))), v)
				return o
			out.append(Clip(c.name, lap, go, True, speed=reach / (stand * lap), wind=min(reach / (stand * lap), 3.5))); continue
		if c.name.startswith('Death'): out.append(death(a)); continue
		c.fn = calmed(c.fn)
		if raised and c.name in raised: c.fn = over(c.fn, raised[c.name](c))
		out.append(c)
	return a, out

def sinks(low, over_=84, legs={}, back=False, then={}):
	"""How they die: struck, the legs give under them, and the whole of them goes over on a side"""
	def make(a):
		b = a.base; L = a.rig.leg; z = {**{k: b[k] for k in ('hip', 'hipr', 'spn', 'cst', 'hed', 'rh', 'lh', 'grip', 'rfree', 'lfree', 'rw')}, **{l + e: (0, 0, 0) for l in a.rig.legs for e in ('', 'r')}, 'loose': (0,)}; free = dict(grip=(0,), rfree=(.8,), lfree=(1,))
		side = {'hip': (.34 / L, 0, -low / L), 'hipr': (0, 6, over_), 'spn': (4, 0, 10), 'cst': (-8, 10, 12), 'hed': (10, 14, 10), 'loose': (1,), 'rh': (.72, .40, .10), 'lh': (.80, .30, -.30), **legs}
		return Clip('Death_A', 1.8, keys((0, z), (.16, {'hip': (0, -.12, .02), 'hipr': (-10, 4, 0), 'cst': (-24, 10, 6), 'hed': (-16, -8, 0), 'rh': (.62, .30, .20), 'lh': (.60, .30, .20), **free}),
			(.55, {'hip': (.05, .10, -low * .50 / L), 'hipr': (10, 0, 10), 'spn': (12, 0, 4), 'cst': (22, 4, 4), 'hed': (26, 0, 6), 'rh': (.50, .30, -.55), 'lh': (.50, .40, -.50), 'loose': (0,), **{l: (.05, -.10 if i % 2 else .08, 0) for i, l in enumerate(a.rig.legs)}}),
			(1.00, side), (1.12, {**side, 'hip': (.34 / L, 0, (.05 - low) / L), 'spn': (0, 0, 4)}), (1.30, side), (1.8, {'hed': (18, 20, 16), 'cst': (-4, 12, 16), **then})))
	return make
