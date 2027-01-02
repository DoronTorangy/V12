"""
How a blow or a gesture of The Red Centuries is said (`moves.py`): a few whole poses on one clock, and everything between them worked out.

A pose says only what changes from the pose before it. Besides what `motion.py` knows (`rh`, `rw`, `lh`, `grip`, `jaw`, a wing, a leg of many…, all as
they are there, not added to anything):
- `turn`, `bow`, `tilt`  the whole trunk to the left, forward, leaning to the left, in degrees more than it rests: hips, spine and chest share it, and
  the head stays on whoever is fought (`look` adds to the head; `gaze` 0 lets it go with the body)
- `H` the hips (outward, forward, up) in legs more than they rest; `L`, `R` the feet the same way, and the heel up in degrees: a foot that goes
  somewhere else is lifted by itself on its way
- `spin` the whole of them round on the spot, `flip` head over heels about the hips, in degrees

`chain` makes the blows of an attack that follow on one another, `cast` a gesture, `acts` anything else, moment by moment.
"""
import math

import numpy as np
from mathutils import Quaternion, Vector

from motion import BASE, D, Clip, smooth

# so much sooner than the hands the rest of a body goes, in seconds: a blow comes up out of the feet
LEADS = dict(**{leg + side + turned: .040 for leg in ('fore', 'hind', 'one', 'two', 'three', 'four') for side in ('.l', '.r') for turned in ('', 'r')}, H=.040, L=.045, R=.045, turn=.028, bow=.024, tilt=.028, spin=.020, look=.05, hipr=.036, rump=.02, rw=-.008, lw=-.008, re=-.008, le=-.008)
# directions with a length: between two of them one goes round, not through
ROUND = {'rh', 'lh', 'rw', 'lw', 're', 'le', 'rp', 'lp'}
MORE = dict(turn=(0,), bow=(0,), tilt=(0,), spin=(0,), flip=(0,), gaze=(1,), look=(0, 0, 0), H=(0, 0, 0), L=(0, 0, 0, 0), R=(0, 0, 0, 0))
# of a turn of the trunk: what the hips, the spine and the chest do
SHARES = dict(turn=(.36, .26, .38), bow=(.28, .30, .42), tilt=(.25, .35, .40))
# (who stands on many legs turns above them)
MANY = dict(turn=(.10, .40, .50), bow=(.12, .38, .50), tilt=(.10, .40, .50))


def tup(v): return tuple(v) if isinstance(v, (tuple, list)) else (v,)


class Mover:
	"""One of them as `Clip.bake` wants them: their rig and their resting pose, and poses said the way above"""
	def __init__(self, actor, shares=None, held=()):
		self.actor, self.rig, self.base = actor, actor.rig, actor.base
		# (what is in each hand, and how far it goes either way from the grip)
		self.held = {at[-1]: reach(what) for what, at in held if at.startswith('handslot')}
		self.shares = shares or (MANY if hasattr(actor.rig, 'legs') else SHARES)
		self.rest = {**{k: tup(v) for k, v in {**BASE, **actor.base}.items()}, **MORE}
		# (a leg of many, a wing, a rib: nothing more than it rests, unless said)
		for name in (*getattr(actor.rig, 'legs', ()), *getattr(actor.rig, 'extra', ())): self.rest.setdefault(name, (0, 0, 0))
		for name in getattr(actor.rig, 'legs', ()): self.rest.setdefault(name + 'r', (0, 0, 0))

	def resolved(self, c):
		b, out = self.rest, {k: v for k, v in c.items() if k not in MORE}
		turn, bow, tilt = (c[k][0] for k in ('turn', 'bow', 'tilt'))
		gaze = c['gaze'][0]
		for i, part in enumerate(('hipr', 'spn', 'cst')):
			share = [self.shares[k][i] for k in ('bow', 'turn', 'tilt')]
			out[part] = tuple(x + y * k for x, y, k in zip(c.get(part, b[part]), (bow, turn, tilt), share))
		back = lambda v, most: max(-most, min(most, v))
		out['hed'] = tuple(x + y + z for x, y, z in zip(c.get('hed', b['hed']), c['look'], (back(-bow * .66, 46) * gaze, back(-turn * .92, 78) * gaze, -tilt * .5 * gaze)))
		out['hip'] = tuple(x + y for x, y in zip(b['hip'], c['H']))
		for side, foot in (('l', 'L'), ('r', 'R')):
			f = c[foot]
			out[side + 'f'] = tuple(x + y for x, y in zip(b[side + 'f'], f))
			turned = b[side + 'fr']
			out[side + 'fr'] = (turned[0] + f[3], turned[1], turned[2])
		return out

	def pose(self, c):
		said = self.resolved(c)
		world, place = self.actor.pose(said)
		if c['flip'][0] == 0: world, place = self.above(said, world, place)
		spin, flip = c['spin'][0], c['flip'][0]
		if flip:
			q, at = Quaternion((1, 0, 0), D(flip)), place['hips'].copy()
			for name in world:
				if name != 'root': world[name], place[name] = q @ world[name], at + q @ (place[name] - at)
		if spin:
			q = Quaternion((0, 0, 1), D(spin))
			for name in world:
				if name != 'root': world[name], place[name] = q @ world[name], q @ place[name]
		return world, place


	def above(self, said, world, place):
		"""What is held stops at the ground: its far end is turned up as much as it needs, and a butt that would go in lifts the hand"""
		for _ in range(3):
			changed = {}
			for side, (low, high) in self.held.items():
				slot = 'handslot.' + side
				if said['grip'][0] > .5 and side == 'l' or slot not in place: continue
				up = world[slot] @ self.rig.turns[slot] @ Vector((0, 0, 1)); at = place[slot]; into = world['chest'].inverted(); x = 1 if side == 'l' else -1
				if high > .3 and at.z + up.z * high < GROUND:
					z = max(-1.0, min(1.0, (GROUND - at.z) / high)); flat = Vector((up.x, up.y, 0)); flat = (flat if flat.length > .05 else Vector((0, -1, 0))).normalized() * math.sqrt(1 - z * z)
					v = into @ Vector((flat.x, flat.y, z)); changed[side + 'w'] = (v.x * x, -v.y, v.z)
				elif low < -.1 and at.z + up.z * low < GROUND:
					v = into @ Vector((0, 0, GROUND - at.z - up.z * low)) / self.rig.arm; was = said[side + 'h']; changed[side + 'h'] = (was[0] + v.x * x, was[1] - v.y, was[2] + v.z)
			if not changed: break
			said = {**said, **changed}; world, place = self.actor.pose(said)
		return world, place


GROUND = .035
def reach(thing):
	"""How far a thing goes from its grip: down, and up"""
	import os
	from acting import OUT, read
	file, _ = read(os.path.join(OUT, thing + '.glb'))
	ends = [file['accessors'][p['attributes']['POSITION']] for p in file['meshes'][0]['primitives']]
	return min(e['min'][1] for e in ends), max(e['max'][1] for e in ends)


def mix(a, b, t):
	"""A pose between two whole ones (past the second with `t` over 1)"""
	return {k: tuple(x + (y - x) * t for x, y in zip(a[k], b[k])) for k in a}


def tracks(moments, leads):
	"""`moments`: (second, whole pose). Each thing eases through them without going past any (a monotone cubic), feet lifted as they are moved"""
	ts = np.array([t for t, _ in moments], float)
	n, made = len(ts), {}
	for k in moments[0][1]:
		vs = np.array([p[k] for _, p in moments], float)
		if (vs == vs[0]).all(): made[k] = (vs[0], None, None); continue
		slope, d = np.zeros_like(vs), (vs[1:] - vs[:-1]) / (ts[1:] - ts[:-1])[:, None]
		for i in range(1, n - 1):
			a, b, ha, hb = d[i - 1], d[i], ts[i] - ts[i - 1], ts[i + 1] - ts[i]
			w1, w2 = 2 * hb + ha, hb + 2 * ha
			with np.errstate(divide='ignore', invalid='ignore'): m = (w1 + w2) / (w1 / a + w2 / b)
			slope[i] = np.where(a * b > 0, np.nan_to_num(m), 0)
		long = np.linalg.norm(vs, axis=1) if k in ROUND else None
		made[k] = (vs, slope, long)
	def fn(t):
		out = {}
		for k, (vs, slope, long) in made.items():
			if slope is None: out[k] = tuple(vs); continue
			at = min(max(t + leads.get(k, 0), 0), ts[-1])
			i = min(int(np.searchsorted(ts, at, 'right')) - 1, n - 2)
			h = ts[i + 1] - ts[i]; s = (at - ts[i]) / h
			v = (1 + 2 * s) * (1 - s) ** 2 * vs[i] + s * (1 - s) ** 2 * h * slope[i] + s * s * (3 - 2 * s) * vs[i + 1] + s * s * (s - 1) * h * slope[i + 1]
			if long is not None:
				far, want = np.linalg.norm(v), long[i] + (long[i + 1] - long[i]) * smooth(s)
				if far > .12: v = v * (want / far)
			if k in ('L', 'R'):
				gone = math.hypot(*(vs[i + 1] - vs[i])[:2])
				if gone > .04 and max(vs[i][2], vs[i + 1][2]) < .05: v = v + np.array((0, 0, min(.13, gone * .40) * math.sin(math.pi * s), 0))
			out[k] = tuple(float(x) for x in v)
		return out
	return fn


class Who:
	"""A hero whose blows are made: `d` seconds from the start of a swing to its blow (the rules' `damagePoint`), `heavy` how far ahead of the hands the body goes"""
	def __init__(self, model, d, heavy=1.0, jolt=3.0):
		self.mover = Mover(model.actor, held=model.held)
		self.rest, self.d, self.jolt = self.mover.rest, d, jolt
		self.leads = {k: v * heavy for k, v in LEADS.items()}
		self.made = []

	def after(self, was, change): return {**was, **{k: tup(v) for k, v in change.items()}}

	def acts(self, name, long, hit, *said, jolt=None, start=None, mask=None):
		"""A clip, moment by moment: (second, what changes)"""
		now, moments = start or self.rest, []
		for t, change in said:
			now = self.rest if change is HOME else self.after(now, change)
			moments.append((t, now))
		if moments[0][0] > 0: moments.insert(0, (0, start or self.rest))
		if moments[-1][0] < long: moments.append((long, self.rest))
		return self.clip(name, long, hit, moments, jolt, mask)

	def clip(self, name, long, hit, moments, jolt=None, mask=None):
		fn, much = tracks(moments, self.leads), self.jolt if jolt is None else jolt
		def shaken(t):
			p = fn(t)
			if much and hit is not None and t > hit:
				k = much * math.exp(-(t - hit) / .075) * math.sin((t - hit) * 52)
				p['bow'] = (p['bow'][0] + k,); p['tilt'] = (p['tilt'][0] + k * .5,)
				p['H'] = (p['H'][0], p['H'][1], p['H'][2] - abs(k) * .004)
			return p
		made = Clip(name, long, shaken, hit=hit, marks=[('hit', hit)] if hit is not None else [])
		made.fps, made.mask = 60, mask
		self.made.append(made)
		return made

	def blow(self, start, end, name, hit, wind, land, through, tail=.80, w=.50, hang=.80, th=.055, hold=.26, home=.60, then=(), jolt=None, mask=None, deep=.07):
		"""Wound up (a moment in which it hangs, still going back a little), there in a few frames, through, held as it sinks, and home.
		`w`, `hang`: shares of the time to the blow; `th`, `hold`: seconds after it; `home`: where of the tail the way back is half gone; `then`: more on the way"""
		a = self.after(start, wind); b = self.after(a, land); c = self.after(b, through)
		moments = [(0, start), (hit * w, a), (hit * hang, mix(b, a, 1 + deep)), (hit, b), (hit + th, c), (hit + hold, mix(b, c, 1.05))]
		now = c
		for t, change in then: now = self.after(now, change); moments.append((hit + t, now))
		moments += [(hit + max(tail * home, moments[-1][0] - hit + .08), mix(now, end, .62)), (hit + tail, end)]
		return self.clip(name, hit + tail, hit, moments, jolt, mask)

	def chain(self, *blows, flow=.34):
		"""The blows of the attack, in the order they are struck: each ends on its way into the next one's wind-up, the last at rest"""
		start = self.rest
		for i, blow in enumerate(blows):
			end = self.rest
			if i + 1 < len(blows): end = mix(self.rest, self.after(self.rest, blows[i + 1]['wind']), flow)
			# (nobody's feet are left in the air)
			for foot in ('L', 'R'): end = {**end, foot: (*end[foot][:2], 0, end[foot][3] * .5)}
			self.blow(start, end, 'Strike_%d' % (i + 1), **{'hit': self.d, **blow})
			start = end

	def cast(self, name, hit, wind, land, through, tail=.44, **more):
		"""A gesture: it goes off at `hit`, and lets them go soon after, for they may walk"""
		return self.blow(self.rest, self.rest, name, max(hit, .10), wind, land, through, **{'tail': tail, 'hold': .20, 'home': .66, 'jolt': self.jolt * .5, **more})


HOME = object()

# ------------------------------------------------------------------ what one does with something long in the right hand, or in both

# from where a blow comes: R and L beside the body, U over it, D by the ground
FROM = dict(
	R=dict(rh=(.44, .04, .04), rw=(.48, -.84, .26), rp=(.6, -1, .2), lp=(.2, .4, -1), turn=-56, bow=2, tilt=0),
	L=dict(rh=(-.44, .46, .06), rw=(-.90, -.34, .28), rp=(.8, .3, .2), lp=(1, -.6, -.2), turn=50, bow=4, tilt=0),
	U=dict(rh=(.10, .08, .80), rw=(.02, -.82, .50), rp=(1, .2, 0), lp=(1, .3, 0), turn=-14, bow=-24, tilt=0),
	UR=dict(rh=(.42, .0, .60), rw=(.32, -.72, .60), rp=(1, -.3, 0), lp=(.6, .4, -.6), turn=-42, bow=-14, tilt=-7),
	UL=dict(rh=(-.22, .36, .72), rw=(-.58, -.50, .64), rp=(1, .3, .1), lp=(1, -.2, 0), turn=36, bow=-10, tilt=7),
	DR=dict(rh=(.46, -.16, -.58), rw=(.42, -.82, -.38), rp=(.6, -1, .1), lp=(.3, .1, -1), turn=-52, bow=14, tilt=6),
	DL=dict(rh=(-.32, .42, -.52), rw=(-.78, -.42, -.46), rp=(.8, .2, -.2), lp=(1, -.7, -.2), turn=46, bow=16, tilt=-6))
# where it goes on to
TO = dict(
	R=dict(rh=(.68, .44, .02), rw=(.92, .14, .22), turn=-44, bow=6, tilt=-5),
	L=dict(rh=(-.52, .60, .02), rw=(-.92, .12, .28), turn=46, bow=9, tilt=5),
	D=dict(rh=(-.02, .82, -.40), rw=(0, .94, .24), turn=8, bow=42, tilt=0),
	DL=dict(rh=(-.38, .58, -.48), rw=(-.76, .50, -.42), turn=42, bow=30, tilt=6),
	DR=dict(rh=(.58, .36, -.54), rw=(.72, .42, -.54), turn=-38, bow=26, tilt=-6),
	UL=dict(rh=(-.26, .50, .58), rw=(-.62, .08, .78), turn=34, bow=-10, tilt=-6),
	UR=dict(rh=(.46, .38, .62), rw=(.58, -.04, .80), turn=-36, bow=-12, tilt=6))


def swing(come, go, land={}, wind={}, through={}, step=.22, **how):
	"""A cut from one side to another, past whoever stands ahead. `step`: how far the front foot goes into it"""
	a, c = {**FROM[come], **wind}, {**TO[go], **through}
	falls, rises = 'U' in come and 'D' in go, 'D' in come and 'U' in go
	straight = come == 'U' or go == 'D'
	meets = dict(rh=(0, .90, -.16 if straight else -.06 if falls else -.10 if rises else -.04), rw=(0, .84, .54) if straight else (0, .95, .28) if falls else (0, 1, -.06) if rises else (0, 1, .04),
		turn=a['turn'] * .2 + c['turn'] * .35, bow=(c['bow'] * .72 if straight else (a['bow'] + c['bow']) * .5), tilt=0, H=(0, step * .75, -.08), L=(0, step, 0, 0), R=(0, -.03, 0, 24))
	return dict(wind=dict(H=(0, -.09, -.02), L=(0, -.03, 0, 0), R=(0, -.02, 0, 0), **a) if 'H' not in a else a, land={**meets, **land}, through={**dict(H=(0, step * .85, -.11)), **c}, **how)


def other(pose):
	"""The same with the other hand, and from the other side"""
	swap = {'r': 'l', 'l': 'r', 'R': 'L', 'L': 'R'}
	out = {}
	for k, v in pose.items():
		if k in ('turn', 'tilt', 'spin'): out[k] = tuple(-x for x in tup(v)) if isinstance(v, tuple) else -v
		elif k in ('L', 'R'): out[swap[k]] = v
		elif k in ('rh', 'lh', 'rw', 'lw', 're', 'le', 'rp', 'lp', 'rfree', 'lfree', 'rsh', 'lsh'): out[swap[k[0]] + k[1:]] = v
		elif k.endswith('.l'): out[k[:-2] + '.r'] = v if not isinstance(v, tuple) else (v[0], -v[1], -v[2]) if len(v) == 3 and not k.startswith(('fore.', 'hind.', 'one.', 'two.', 'three.', 'four.')) else v
		elif k.endswith('.r'): out[k[:-2] + '.l'] = v if not isinstance(v, tuple) else (v[0], -v[1], -v[2]) if len(v) == 3 and not k.startswith(('fore.', 'hind.', 'one.', 'two.', 'three.', 'four.')) else v
		elif k == 'H': out[k] = (-v[0], v[1], v[2])
		elif k == 'look': out[k] = (v[0], -v[1], -v[2])
		else: out[k] = v
	return out
