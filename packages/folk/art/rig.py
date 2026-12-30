"""The skeleton every one of the folk is built on: one set of names, each with its own proportions, and chains of its own (a cape, a
braid, a beard) that swing by themselves. Every joint rests unturned (its place alone), so a pose is said in plain turns; the slots of
the hands alone are turned, as the shared characters' are (`handslot`): what is held stands up in its own file and points forward from the
hand, its front off the back of the hand. `backslot`, `hipslot.l` and `hipslot.r` hold what is worn: a quiver, a sheathed sword.
Metres; up is Z, the front is -Y, so the left side is +X"""
import math
from mathutils import Matrix, Quaternion, Vector

SIDES = (('.l', 1), ('.r', -1))

class Rig:
	"""`joints`: name → (its parent, its place at rest). `ends`: where the last of a chain ends"""
	def __init__(self, ankle=0.11, shin=0.33, thigh=0.34, hipwide=0.145, waist=0.13, belly=0.17, chest=0.31, neck=0.01, head=0.27,
			shoulder=0.325, collar=0.10, upper=0.30, fore=0.29, hand=0.16, foot=0.22, toe=0.10, arm=50, stoop=0.05, crane=0.03, feet=0.045):
		self.joints, self.ends, self.chains, self.turns = {}, {}, [], {}
		def put(name, parent, x, y, z): self.joints[name] = (parent, Vector((x, y, z)))
		hip = ankle + shin + thigh
		self.leg, self.arm, self.headhigh, self.hip = shin + thigh, upper + fore, head, hip
		put('root', None, 0, 0, 0)
		put('hips', 'root', 0, 0, hip + 0.03)
		put('spine', 'hips', 0, -stoop * 0.15, hip + waist)
		put('chest', 'spine', 0, -stoop * 0.45, hip + waist + belly)
		top = hip + waist + belly + chest
		put('neck', 'chest', 0, -stoop * 0.9 , top)
		put('head', 'neck', 0, -stoop - crane, top + neck)
		put('jaw', 'head', 0, -stoop - crane - head * 0.12, top + neck + head * 0.18)
		self.ends['head'] = Vector((0, -stoop - crane, top + neck + head))
		self.ends['jaw'] = Vector((0, -stoop - crane - head * 0.45, top + neck + head * 0.05))
		turn = math.radians(arm)
		for s, x in SIDES:
			at = top - 0.045
			put('shoulder' + s, 'chest', x * collar, -stoop * 0.8, at)
			put('upperarm' + s, 'shoulder' + s, x * shoulder, -stoop * 0.8 + 0.01, at - 0.01)
			a = self['upperarm' + s]
			way = Vector((x * math.cos(turn), 0.10, -math.sin(turn))).normalized()
			put('lowerarm' + s, 'upperarm' + s, *(a + way * upper))
			b = self['lowerarm' + s]
			way = Vector((x * math.cos(turn), -0.12, -math.sin(turn))).normalized()
			put('hand' + s, 'lowerarm' + s, *(b + way * fore))
			back = Vector((0, -1, 0)).cross(way) * x
			back = (back - way * back.dot(way)).normalized()
			put('handslot' + s, 'hand' + s, *(self['hand' + s] + way * hand * 0.78 - back * hand * 0.3))
			# (up of what is held → forward, its front → off the back of the hand)
			up, front = (Vector((0, -1, 0)) - way * way.y * -1).normalized(), back
			self.turns['handslot' + s] = Matrix(((-front).cross(up), -front, up)).transposed().to_quaternion()
			self.ways = getattr(self, 'ways', {}); self.ways[s] = (way, back)
			self.ends['handslot' + s] = self['hand' + s] + way * hand * 1.6
			put('upperleg' + s, 'hips', x * hipwide, 0, hip)
			put('lowerleg' + s, 'upperleg' + s, x * (hipwide + feet * 0.5), -0.025, hip - thigh)
			put('foot' + s, 'lowerleg' + s, x * (hipwide + feet), 0.015, ankle)
			put('toes' + s, 'foot' + s, x * (hipwide + feet), -foot * 0.62, ankle * 0.35)
			self.ends['toes' + s] = Vector((x * (hipwide + feet), -foot * 0.62 - toe, ankle * 0.3))

		put('backslot', 'chest', 0, -stoop * 0.5 + 0.14, top - 0.12)
		for s, x in SIDES: put('hipslot' + s, 'hips', x * (hipwide + 0.09), 0, hip + 0.08)

	def __getitem__(self, name): return self.joints[name][1].copy()

	def at(self, name, x=0.0, y=0.0, z=0.0): return self[name] + Vector((x, y, z))

	def chain(self, name, parent, points, stiff=0.12, loose=0.92, weight=1.0, thick=0.02, hang=0.0, drop=0.0):
		"""What swings by itself: joints through `points` (the last is its end). `stiff`: how it keeps its shape, 0 to 1. `hang`: how much of that shape is
		told from the ground and not from the body (a skirt of one who leans hangs as one of who stands upright); `drop`: how much of it is none
		but straight down"""
		names = []
		for i, p in enumerate(points[:-1]):
			joint = '%s.%d' % (name, i + 1)
			self.joints[joint] = (parent, Vector(p))
			names.append(joint); parent = joint
		self.ends[names[-1]] = Vector(points[-1])
		self.chains.append(dict(name=name, joints=names, stiff=stiff, loose=loose, weight=weight, thick=thick, hang=hang, drop=drop))
		return names

	@property
	def names(self): return list(self.joints)

	def end(self, name):
		"""Where a joint's piece of the body ends: at the joint that goes on from it"""
		if name in self.ends: return self.ends[name].copy()
		on = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
		for a, b in (('shoulder', 'upperarm'), ('upperarm', 'lowerarm'), ('lowerarm', 'hand'), ('hand', 'handslot'), ('upperleg', 'lowerleg'), ('lowerleg', 'foot'), ('foot', 'toes')):
			for s, _ in SIDES: on[a + s] = b + s
		if name in on: return self[on[name]]
		stem, dot, n = name.rpartition('.')
		if dot and n.isdigit() and '%s.%d' % (stem, int(n) + 1) in self.joints: return self['%s.%d' % (stem, int(n) + 1)]
		return self[name] + Vector((0, 0, 0.05))
