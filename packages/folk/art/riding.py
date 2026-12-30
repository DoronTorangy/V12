"""
How a horse of the steppe moves (`steed.py`), alone or with somebody on it. A pose says the horse's joints by their names, and beside them the
rider as every one of the folk is said (`motion.BASE`), as they sit: whatever the horse does under them goes up through the seat, and their feet stay in the stirrups.

What a pose says of the horse: turns are (nose down, to the left, leaning to the left) in degrees; places are (outward, forward, up) in metres.
- `go` how far its body is from where it stands; `steed`, `withers`, `crest`, `poll`, `skull`, `bit` its turns, from the body up; `ear.l`, `ear.r`
- `fore.l`, `fore.r`, `hind.l`, `hind.r` a hoof from where it stands; `fore.lr` … its turn (heel up, outward, rolled)
- `forefree`, `hindfree` 1: those legs go with the body and not with the ground (it rears, it lies)
And of the rider: `sits` 1 in the saddle, 0 thrown: then their hips are `fly` (outward, forward, up, metres) from where they sat, turned by `flyr`; `level` how much of
the horse's pitch they take up in the waist.
"""
import math
import numpy as np
from mathutils import Quaternion, Vector
from motion import BASE, Actor, Clip, keys, smooth, turn
from steed import LEGS, SEAT

REST = {'go': (0, 0, 0), 'forefree': (0,), 'hindfree': (0,), 'sits': (1,), 'fly': (0, 0, 0), 'flyr': (0, 0, 0), 'level': (.55,),
	**{name: (0, 0, 0) for name in ('steed', 'withers', 'crest', 'poll', 'skull', 'bit', 'ear.l', 'ear.r')},
	**{leg: (0, 0, 0) for leg in LEGS}, **{leg + 'r': (0, 0, 0) for leg in LEGS}}


class Steed(Actor):
	"""A horse alone"""
	def __init__(self, rig, **base):
		self.rig, self.base = rig, {**REST, **base}

	def pose(self, said):
		c = {**self.base, **said}
		world, place = {'root': Quaternion()}, {'root': Vector()}
		self.horse(c, world, place)
		for name in ('hips', 'head'):
			parent = self.rig.joints[name][0]
			world[name] = world[parent].copy()
			place[name] = place[parent] + world[parent] @ (self.rig[name] - self.rig[parent])
		return world, place

	def horse(self, c, world, place):
		rig = self.rig
		for name in rig.steed:
			parent, at = rig.joints[name]
			world[name] = world[parent] @ turn(c[name])
			place[name] = place[parent] + world[parent] @ (at - rig[parent])
			if name == 'steed':
				x, forward, up = c['go']
				place[name] += Vector((x, -forward, up))
		for leg, (one, two, end, pole) in rig.hooves.items():
			self.leg(c, world, place, leg, one, two, end, pole)

	def leg(self, c, world, place, leg, one, two, end, pole):
		rig = self.rig
		parent = rig.joints[one][0]
		side = 1 if leg.endswith('.l') else -1
		start = place[parent] + world[parent] @ (rig[one] - rig[parent])
		pitch, out, roll = c[leg + 'r']
		x, forward, up = c[leg]
		foot = turn((pitch, side * out, side * roll))
		ankle, toe = rig[end], rig.end(end)
		# (it turns about the toe as its heel comes up, about its heel as the toe does)
		about = toe if pitch > 0 else Vector((ankle.x, ankle.y - .02, 0))
		goal = about + foot @ (ankle - about) + Vector((side * x, -forward, up))
		free = c[leg[:4] + 'free'][0]
		body = world['steed']
		loose = place['steed'] + body @ (goal - rig['steed'])
		goal = goal.lerp(loose, free)
		way = body @ Vector((side * .04, pole, 0))
		q1, q2, at, _ = self.bend(start, goal, way, one, two, end)
		world[one], world[two], world[end] = q1, q2, foot.slerp(body @ foot, free)
		place[one], place[two], place[end] = start, start + q1 @ (rig[two] - rig[one]), at


class Mounted(Steed):
	"""A horse and who rides it"""
	def __init__(self, rig, **base):
		self.rig = rig
		leg = rig.leg
		# (an ankle in the stirrup, told from the hips as they sit, against where it hangs)
		stirrup = Vector((.332, -.090, .800)) - Vector(SEAT) + rig['hips'] - rig['foot.l']
		foot = (stirrup.x / leg, -stirrup.y / leg, stirrup.z / leg)
		self.seat = dict(hip=(0, 0, 0), lf=foot, rf=foot, lfr=(-6, 16, 0), rfr=(-6, 16, 0), lk=(.75,), rk=(.75,))
		self.base = {**BASE, **REST, **self.seat, **base}

	def pose(self, said):
		rig = self.rig
		c = {**self.base, **said}
		world, place = {'root': Quaternion()}, {'root': Vector()}
		self.horse(c, world, place)
		sits = min(max(c['sits'][0], 0), 1)
		pitch, _, roll = c['steed']
		# (who rides does not go over with the horse: the waist takes up part of it)
		up = c['level'][0] * sits
		hipr = c['hipr']
		theirs = {key: c[key] for key in BASE}
		theirs['hipr'] = (hipr[0] - pitch * up, hipr[1], hipr[2] - roll * up * .8)
		worlds, places = Actor.pose(self, theirs)
		seat = place['steed'] + world['steed'] @ (Vector(SEAT) - rig['steed'])
		x, forward, high = c['fly']
		about = turn(c['flyr']).slerp(world['steed'], sits)
		at = (Vector(SEAT) + Vector((x, -forward, high))).lerp(seat, sits)
		hips = rig['hips']
		for name in worlds:
			if name == 'root':
				continue
			world[name] = about @ worlds[name]
			place[name] = at + about @ (places[name] - hips)
		return world, place


class Ride(Clip):
	"""A clip in which more than the hips goes from its place: every joint of `rig.moved`"""
	def bake(self, actor):
		super().bake(actor)
		rig = actor.rig
		steps = round(self.long * self.fps)
		at = [i / steps * self.long for i in range(steps)] + [0 if self.loop else self.long]
		self.moved = {joint: [] for joint in rig.moved}
		for t in at:
			world, place = actor.pose(self.fn(t))
			for joint in rig.moved:
				parent = rig.joints[joint][0]
				self.moved[joint].append(world[parent].inverted() @ (place[joint] - place[parent]))
		self.frames = [(turns, self.moved['hips'][i]) for i, (turns, _) in enumerate(self.frames)]
		return self

	def written(self, put, names, gl):
		said = super().written(put, names, gl)
		times = put(np.arange(len(self.frames), dtype='<f4') / self.fps, 'SCALAR', 5126, span=True)
		for joint, places in self.moved.items():
			if joint == 'hips':
				continue
			values = np.array([(p.x, p.z, -p.y) for p in places], '<f4').round(5)
			said['samplers'].append({'input': times, 'output': put(values, 'VEC3', 5126), 'interpolation': 'LINEAR'})
			said['channels'].append({'sampler': len(said['samplers']) - 1, 'target': {'node': names.index(joint), 'path': 'translation'}})
			said['extras']['bytes'] += values.nbytes
		return said


# ------------------------------------------------------------------ its gaits
def wave(p, of=1, on=0.0):
	return math.sin(math.tau * (p * of - on))


def hoof(p, reach, down, lift, fold, ahead=0.0, heel=46):
	"""Where a hoof is in a lap that begins as it lands: down for `down` of it, then folded up under it and thrown forward. → (its place, its turn)"""
	p %= 1.0
	if p < down:
		q = p / down
		return (0, reach * (.5 - q) + ahead, 0), (-7 * max(0, 1 - q / .15) + heel * smooth((q - .55) / .45), 0, 0)
	q = (p - down) / (1 - down)
	forward = -.5 + q - math.sin(math.tau * q) / math.tau * .85
	over = .10 * math.sin(math.pi * smooth((q - .55) / .45))
	up = math.sin(math.pi * q ** .72) ** 1.15
	pitch = heel * (1 - smooth(q / .22)) + fold * math.sin(math.pi * min(1, q / .82)) ** 1.1 - 7 * smooth((q - .80) / .20)
	return (0, reach * (forward + over) + ahead, lift * up), (pitch, 0, 0)


def gait(lap, landing, reach, down, lift, fold, body):
	"""`landing`: when in the lap each hoof lands; `body(p)`: the rest of it"""
	def fn(t):
		p = t / lap
		out = {}
		for leg, at in landing.items():
			hind = leg.startswith('hind')
			out[leg], out[leg + 'r'] = hoof(p - at, reach, down, lift * (.72 if hind else 1), fold * (.80 if hind else 1), -.04 if hind else .04)
		return {**out, **body(p)}
	return fn, reach / (down * lap)


def gallop(p, much=1.0, head=0.0):
	"""The body of a gallop: it gathers in the air, comes down on the hind legs, goes over them onto the fore. `head`: how much higher it is carried"""
	return {
		'go': (0, .03 * wave(p, 1, .35), -.035 + much * .075 * math.cos(math.tau * (p - .86)) + .012 * wave(p, 2, .1)),
		'steed': (much * 8.0 * wave(p, 1, .31), 0, .8 * wave(p)),
		'withers': (much * -7.5 * wave(p, 1, .42) + 1.5, 0, 0),
		'crest': (17 - head + much * 8 * wave(p, 1, .40), 0, 0),
		'poll': (6 - head * .5 + much * 6 * wave(p, 1, .46), 0, 0),
		'skull': (-26 + head * .9 - much * 9 * wave(p, 1, .43), 0, 0),
		'bit': (5 + 3 * wave(p, 1, .2), 0, 0),
		'ear.l': (-34, 0, -14), 'ear.r': (-34, 0, 14)}


def walk(p):
	return {
		'go': (.012 * wave(p, 1, .1), 0, -.012 + .012 * wave(p, 2, .15)),
		'steed': (1.0 * wave(p, 2, .1), 0, 2.0 * wave(p, 1, .1)),
		'withers': (.6 * wave(p, 2, .3), 2.4 * wave(p, 1, .25), -1.4 * wave(p, 1, .1)),
		'crest': (12 + 4.5 * wave(p, 2, .22), -1.5 * wave(p, 1, .2), 0),
		'poll': (5 + 2.5 * wave(p, 2, .28), 0, 0),
		'skull': (-8 - 3.5 * wave(p, 2, .30), 0, 0),
		'ear.l': (-6 + 5 * wave(p, 1, .3), 0, 0), 'ear.r': (-6 - 5 * wave(p, 1, .3), 0, 0)}


GALLOP = {'hind.r': .0, 'hind.l': .11, 'fore.r': .36, 'fore.l': .49}
WALK = {'hind.l': .0, 'fore.l': .24, 'hind.r': .50, 'fore.r': .74}


def running(lap=.60, name='Running_A', much=1.0, head=0.0, rider=None):
	fn, speed = gait(lap, GALLOP, .96, .25, .30, 72, lambda p: {**gallop(p, much, head), **(rider(p) if rider else {})})
	return Ride(name, lap, fn, True, speed=speed, wind=4.2)


def walking(lap=1.20, rider=None):
	fn, speed = gait(lap, WALK, .78, .62, .10, 44, lambda p: {**walk(p), **(rider(p) if rider else {})})
	return Ride('Walking_A', lap, fn, True, speed=speed, wind=1.2)


# ------------------------------------------------------------------ what it does where it stands
def pulse(t, at, wide):
	"""Up and down again about a moment"""
	return math.exp(-((t - at) / wide) ** 2)


def held(t, start, end, ease=.30):
	return smooth((t - start) / ease) * (1 - smooth((t - end + ease) / ease))


def mix(pose, **more):
	"""A pose with something added to it"""
	out = dict(pose)
	for name, by in more.items():
		name = name.replace('_', '.')
		out[name] = tuple(a + b for a, b in zip(out.get(name, REST.get(name, (0, 0, 0))), by))
	return out


def standing(t, long):
	"""It stands and breathes, shifts its weight, its ears go"""
	p = t / long
	breath = math.sin(math.tau * p * round(long / 3.4))
	flick = pulse(t, long * .22, .07) + pulse(t, long * .245, .07) + pulse(t, long * .81, .07)
	other = pulse(t, long * .44, .08) + pulse(t, long * .70, .07)
	shift = math.sin(math.tau * p)
	return {
		'go': (.016 * shift, 0, .006 * breath), 'steed': (.3 * breath, 0, 1.1 * shift), 'withers': (.5 * breath, 1.2 * shift, 0),
		'crest': (3 + 1.6 * breath, 4 * math.sin(math.tau * p * 2 + 1), 0), 'poll': (2, 2 * math.sin(math.tau * p * 2 + .6), 0), 'skull': (2 - 1.4 * breath, 0, 0),
		'ear.l': (-30 * flick, 22 * flick, 0), 'ear.r': (-30 * other, -22 * other, 0)}


def toss(pose, t, at, side=1):
	"""The head thrown up and round, twice, against the bit"""
	x = t - at
	k = held(x, 0, 1.9, .28)
	beat = math.sin(x * 9.4) * k
	return mix(pose, crest=(-13 * k + 9 * beat, side * 9 * k, 0), poll=(-7 * k + 7 * beat, side * 6 * k, 0), skull=(13 * k + 17 * math.sin(x * 9.4 - .7) * k, side * 8 * k, side * 10 * beat),
		bit=(12 * k * max(0, beat), 0, 0), ear_l=(-26 * k, 0, 0), ear_r=(-26 * k, 0, 0), go=(0, -.030 * k, .012 * beat), steed=(-1.6 * k, 0, 0))


def pawing(pose, t, at):
	"""The near fore leg lifted and dragged back over the ground, three times"""
	x = t - at
	k = held(x, 0, 2.7, .30)
	beat = x * 7.6
	up = max(0, math.sin(beat)) * k
	return mix(pose, **{'fore_l': (0, .05 * k + .19 * math.cos(beat) * k, .035 * k + .17 * up), 'fore_lr': (26 * k + 46 * up, 0, 0)}, go=(-.020 * k, -.045 * k, -.014 * k),
		steed=(1.0 * k, 0, -1.6 * k), crest=(15 * k + 3 * up, -5 * k, 0), poll=(6 * k, 0, 0), skull=(-3 * k, 0, 0))


def snorting(pose, t, at):
	"""A shudder down the neck, head low"""
	x = t - at
	k = held(x, 0, 1.3, .30)
	quick = math.sin(x * 34) * math.exp(-((x - .7) / .28) ** 2)
	return mix(pose, crest=(12 * k, 0, 4 * quick), poll=(6 * k, 0, 6 * quick), skull=(4 * k, 0, 9 * quick), ear_l=(0, 0, 14 * quick), ear_r=(0, 0, 14 * quick), withers=(0, 0, 1.4 * quick))


def idle(long=16.8, rider=None):
	"""Alive every 7 to 10 seconds: it tosses its head, it paws the ground"""
	def fn(t):
		pose = standing(t, long)
		pose = toss(pose, t, 2.6)
		pose = pawing(pose, t, 10.2)
		return {**pose, **(rider(t, long) if rider else {})}
	clip = Ride('Idle_A', long, fn, True)
	clip.fps = 15
	return clip


def grazing(long=12.0):
	"""Head down in the grass, tearing at it; a step on; once it looks up and listens"""
	def fn(t):
		up = held(t, 6.6, 9.6, .7)
		down = 1 - up
		tear = math.sin(t * 6.8) * down
		step = smooth((t - 3.0) / .5) * (1 - smooth((t - 11.0) / .6))
		pose = standing(t, long)
		chew = math.sin(t * 11) * (.4 + .6 * down)
		return mix(pose, crest=(66 * down - 8 * up, 9 * math.sin(math.tau * t / long * 2) * down + 12 * up, 0), poll=(30 * down - 4 * up, 0, 0), skull=(-32 * down + 6 * tear + 8 * up, 10 * up, 5 * tear),
			bit=(4 + 5 * chew, 0, 0), withers=(9 * down, 0, 0), steed=(3 * down, 0, 0), go=(0, .02 * step, -.035 * down), fore_l=(.03, .20 * step - .02, .10 * pulse(t, 3.25, .16) + .08 * pulse(t, 11.3, .16)),
			fore_r=(.03, -.14 * down, 0), fore_rr=(10 * down, 0, 0), ear_l=(20 * up, 0, 0), ear_r=(20 * up, 0, 0))
	clip = Ride('Graze', long, fn, True)
	clip.fps = 15
	return clip


# ------------------------------------------------------------------ fear, and what comes of it
ZERO = {name: value for name, value in REST.items() if name not in ('level',)}
UP = {'go': (0, -.27, .015), 'steed': (-46, 0, 0), 'withers': (-6, 0, 0), 'crest': (10, 0, 0), 'poll': (14, 0, 0), 'skull': (20, 0, 0), 'bit': (14, 0, 0), 'forefree': (1,), 'fore.l': (0, .20, .40), 'fore.r': (0, .06, .30),
	'fore.lr': (84, 0, 0), 'fore.rr': (74, 0, 0), 'hind.l': (.03, .06, 0), 'hind.r': (.03, -.03, 0), 'ear.l': (-40, 0, 0), 'ear.r': (-40, 0, 0)}


def rearing(name='Rear', long=2.1, high=1.0, rider=None, marks=()):
	"""Up on its hind legs, the fore ones striking, and down again with its weight"""
	up = {key: tuple(x * high for x in value) if key in ('go', 'steed', 'withers') else value for key, value in UP.items()}
	crouch = {'go': (0, -.10, -.10), 'steed': (4, 0, 0), 'crest': (-16, 0, 0), 'poll': (-6, 0, 0), 'skull': (4, 0, 0), 'fore.l': (0, .02, 0), 'fore.r': (0, .02, 0), 'forefree': (0,)}
	land = {'go': (0, .05, -.105), 'steed': (6, 0, 0), 'withers': (4, 0, 0), 'crest': (26, 0, 0), 'poll': (8, 0, 0), 'skull': (-6, 0, 0), 'bit': (0, 0, 0), 'forefree': (0,), 'fore.l': (.02, .09, 0), 'fore.r': (.02, .02, 0), 'fore.lr': (0, 0, 0), 'fore.rr': (0, 0, 0)}
	said = [(0, ZERO), (.24, crouch), (.62, up), (.80, {'fore.l': (0, .30, .46), 'fore.r': (0, .02, .26), 'fore.lr': (40, 0, 0), 'fore.rr': (92, 0, 0), 'skull': (30, 6, 0)}),
		(.98, {'fore.l': (0, .04, .28), 'fore.r': (0, .32, .48), 'fore.lr': (92, 0, 0), 'fore.rr': (40, 0, 0), 'skull': (12, -6, 0), 'steed': (-50 * high, 0, 2)}),
		(1.14, {**up, 'steed': (-42 * high, 0, 0)}), (1.44, land), (1.66, {**land, 'go': (0, .03, -.02), 'crest': (4, 0, 0)}), (long, ZERO)]
	fn = keys(*said)
	return Ride(name, long, lambda t: {**fn(t), **(rider(t) if rider else {})}, marks=marks)


def shying(long=1.7, rider=None):
	"""It has seen something: it flings itself aside, all four feet at once, head high, and stands shaking"""
	low = {'go': (0, -.09, -.13), 'steed': (-5, 0, 0), 'crest': (-20, -8, 0), 'poll': (-12, -8, 0), 'skull': (26, -14, 0), 'bit': (16, 0, 0), 'ear.l': (26, 0, 0), 'ear.r': (26, 0, 0),
		'fore.l': (.07, .12, 0), 'fore.r': (.07, .06, 0), 'hind.l': (.05, .06, 0), 'hind.r': (.05, .10, 0)}
	leap = {'go': (.24, -.24, .05), 'steed': (-11, 14, 9), 'withers': (-4, 12, 0), 'crest': (-22, -26, 0), 'skull': (28, -24, 0), 'fore.l': (.30, .02, .24), 'fore.r': (-.14, .12, .30), 'hind.l': (.26, -.10, .05), 'hind.r': (-.16, .02, .12),
		'fore.lr': (44, 0, 0), 'fore.rr': (58, 0, 0), 'hind.lr': (14, 0, 0), 'hind.rr': (26, 0, 0)}
	down = {'go': (.40, -.36, -.13), 'steed': (-3, 20, -4), 'withers': (2, 10, 0), 'crest': (-14, -34, 0), 'skull': (22, -22, 0), 'fore.l': (.52, -.20, 0), 'fore.r': (-.32, -.26, 0), 'hind.l': (.46, -.38, 0), 'hind.r': (-.36, -.26, 0),
		'fore.lr': (0, 0, 0), 'fore.rr': (0, 0, 0), 'hind.lr': (0, 0, 0), 'hind.rr': (8, 0, 0)}
	still = {**down, 'go': (.38, -.38, -.05), 'crest': (-20, -30, 0), 'ear.l': (20, 0, 0), 'ear.r': (20, 0, 0)}
	fn = keys((0, ZERO), (.12, low), (.30, leap), (.46, down), (.66, still), (.80, {**still, 'fore.r': (-.30, -.10, .13), 'fore.rr': (50, 0, 0)}), (.94, {**still, 'fore.r': (-.34, -.24, 0), 'fore.rr': (0, 0, 0)}), (1.10, still),
		(1.32, {'go': (.18, -.18, .01), 'steed': (0, 8, 0), 'withers': (0, 4, 0), 'fore.l': (.22, -.06, .10), 'fore.r': (-.30, -.20, 0), 'hind.l': (.40, -.34, 0), 'hind.r': (-.16, -.12, .08), 'crest': (-10, -14, 0), 'skull': (12, -8, 0)}), (long, ZERO))

	def shaken(t):
		pose = fn(t)
		quick = math.sin(t * 52) * held(t, .5, 1.2, .2)
		pose = mix(pose, steed=(0, 0, .8 * quick), skull=(0, 0, 2.4 * quick))
		return {**pose, **(rider(t) if rider else {})}
	return Ride('Shy', long, shaken)


def panic(long=2.8):
	"""It cannot get away: it plunges, throws its head, half rears, wheels on its hind legs, over and over"""
	def fn(t):
		p = t / long
		a, b = wave(p, 2), wave(p, 2, .25)
		up = max(0, wave(p, 2, .06)) ** 1.4
		side = wave(p)
		beat = t * math.tau * 4 / long
		dance = [max(0, math.sin(beat + q)) for q in (0, math.pi)]
		return {'go': (.10 * side, -.10 - .10 * up, -.05 + .05 * up), 'steed': (-19 * up + 3, 11 * side, 5 * b), 'withers': (-5 * up, 7 * side, 0), 'crest': (-15 + 9 * b, 24 * wave(p, 1, .12), 0), 'poll': (-8, 8 * side, 0),
			'skull': (24 + 11 * wave(p, 4, .1), 16 * wave(p, 1, .2), 12 * wave(p, 4, .3)), 'bit': (12 + 8 * wave(p, 4), 0, 0), 'ear.l': (-40, 0, 0), 'ear.r': (-40, 0, 0),
			'forefree': (up,), 'fore.l': (.03 + .10 * side, .06 + .16 * up, .30 * up + .10 * dance[0]), 'fore.r': (.03 - .10 * side, .02 + .02 * up, .22 * up + .10 * dance[1]), 'fore.lr': (66 * up + 24 * dance[0], 0, 0), 'fore.rr': (56 * up + 24 * dance[1], 0, 0),
			'hind.l': (.05 + .05 * side, .06, .07 * dance[1] * (1 - up)), 'hind.r': (.05 - .05 * side, .02, .07 * dance[0] * (1 - up)), 'hind.lr': (22 * dance[1] * (1 - up), 0, 0), 'hind.rr': (22 * dance[0] * (1 - up), 0, 0)}
	return Ride('Panic', long, fn, True)


def cowering(long=3.0):
	"""It is tied, or has given up getting away: sunk on its hind legs, neck low, ears flat, trembling"""
	def fn(t):
		p = t / long
		shake = .5 + .5 * wave(p, 2, .1)
		breath = wave(p, 4)
		quiver = wave(p, 24) * shake
		return {
			'go': (.006 * quiver, .07, -.13 + .008 * breath),
			'steed': (-7 + .5 * breath, 0, 1.2 * quiver),
			'withers': (4, 5 * wave(p), 0),
			'crest': (26 + 2 * breath, 9 * wave(p, 1, .1), 0),
			'poll': (4, 0, 0),
			'skull': (-12 + 1.4 * quiver, 12 * wave(p, 1, .16), 5 * wave(p, 2)),
			'bit': (5 + 4 * max(0, breath), 0, 0),
			'ear.l': (-42, 0, 0),
			'ear.r': (-42, 0, 0),
			'fore.l': (.03, -.10, 0),
			'fore.r': (.03, -.04, 0),
			'hind.l': (.03, -.08, 0),
			'hind.r': (.04, -.02, 0)
		}
	return Ride('Cower', long, fn, True)


def flinching(long=.55, rider=None):
	fn = keys((0, ZERO), (.08, {'go': (-.05, -.07, -.05), 'steed': (-3, 0, 5), 'withers': (0, -5, 0), 'crest': (-13, 12, 0), 'poll': (-6, 8, 0), 'skull': (18, 14, 8), 'bit': (16, 0, 0), 'ear.l': (-36, 0, 0), 'ear.r': (-36, 0, 0), 'fore.r': (.02, -.05, .09), 'fore.rr': (30, 0, 0)}),
		(.24, {'go': (-.03, -.05, -.03), 'fore.r': (.05, -.08, 0), 'fore.rr': (0, 0, 0), 'crest': (6, 4, 0), 'skull': (4, 4, 0)}), (long, ZERO))
	return Ride('Hit_A', long, lambda t: {**fn(t), **(rider(t) if rider else {})})


# (how it lies on its left side: how low its body is, its legs from under it)
LIES = {'go': (.36, .10, -.81), 'steed': (2, 8, 83), 'withers': (2, 5, 0), 'crest': (18, 3, 5), 'poll': (6, 0, 4), 'skull': (6, 4, 0), 'forefree': (1,), 'hindfree': (1,), 'fore.l': (-.02, .30, .16), 'fore.r': (.03, .08, .24), 'hind.l': (-.02, -.05, .10), 'hind.r': (.03, -.26, .20),
	'fore.lr': (46, 0, 0), 'fore.rr': (70, 0, 0), 'hind.lr': (34, 0, 0), 'hind.rr': (40, 0, 0)}


def dying(long=2.3, rider=None):
	"""Struck at a run: its fore legs go, it comes down on its breast and over on its side; one leg moves a last time"""
	fn = keys((0, ZERO), (.14, {'go': (0, -.06, .02), 'steed': (-9, 0, 0), 'crest': (-22, 12, 0), 'poll': (-10, 6, 0), 'skull': (26, 8, 0), 'bit': (24, 0, 0), 'fore.l': (0, .06, .12), 'fore.lr': (30, 0, 0)}),
		(.44, {'go': (.02, .20, -.46), 'steed': (19, 0, 8), 'withers': (4, 0, 0), 'crest': (-6, 6, 0), 'poll': (2, 0, 0), 'skull': (8, 0, 0), 'fore.l': (.05, -.12, .02), 'fore.r': (.05, -.26, .02), 'fore.lr': (96, 0, 0), 'fore.rr': (104, 0, 0), 'hind.l': (.03, .02, 0), 'hind.r': (.03, .10, 0), 'forefree': (0,), 'hindfree': (0,)}),
		(.68, {'go': (.14, .30, -.66), 'steed': (13, 4, 38), 'crest': (16, 8, 8), 'skull': (-4, 6, 0), 'hind.l': (.02, -.06, .02), 'hind.r': (.05, .02, .10), 'hind.lr': (40, 0, 0), 'hind.rr': (52, 0, 0), 'forefree': (.4,), 'hindfree': (.3,)}),
		(.96, {**LIES, 'crest': (-4, 3, 8)}), (1.06, {**LIES, 'go': (.36, .10, -.775), 'steed': (2, 8, 79), 'crest': (22, 3, 0)}), (1.18, LIES),
		(1.50, {'hind.r': (.03, -.12, .10), 'hind.rr': (20, 0, 0), 'crest': (8, 3, 5)}), (1.80, {'hind.r': LIES['hind.r'], 'hind.rr': (40, 0, 0), 'crest': (20, 3, 6), 'bit': (12, 0, 0)}), (long, {**LIES, 'bit': (12, 0, 0), 'crest': (20, 3, 6)}))
	return Ride('Death_A', long, lambda t: {**fn(t), **(rider(t) if rider else {})})


def swept(long=3.2, rider=None):
	"""A wall of water from its right: off its feet, rolled over, legs beating, then under"""
	roll = [(0, 0), (.22, 24), (.60, 78), (1.05, 160), (1.70, 262), (2.40, 338), (long, 392)]
	fn = keys((0, ZERO), (.10, {'go': (.03, -.03, -.08), 'crest': (-18, 16, 0), 'skull': (24, 16, 0), 'ear.l': (-40, 0, 0), 'ear.r': (-40, 0, 0)}),
		(.26, {'go': (.34, 0, .10), 'withers': (0, 10, 0), 'forefree': (.7,), 'hindfree': (.7,), 'bit': (24, 0, 0), 'crest': (-24, 20, 0)}), (.60, {'go': (.75, .05, -.02), 'forefree': (1,), 'hindfree': (1,), 'crest': (4, -20, 0), 'skull': (14, -10, 0)}),
		(1.05, {'go': (.95, .10, -.28), 'withers': (6, -12, 0), 'crest': (-14, 22, 0)}), (1.70, {'go': (1.05, .05, -.12), 'withers': (-4, 10, 0), 'crest': (16, -18, 0), 'skull': (0, 10, 0)}), (2.40, {'go': (1.05, 0, -.55), 'crest': (-6, 16, 0)}), (long, {'go': (1.05, 0, -1.45), 'crest': (12, 0, 0)}))
	turning = keys(*[(t, {'steed': (6 * math.sin(t * 2), -14 * smooth(t / 1.6), a)}) for t, a in roll])

	def fight(t):
		"""Its legs beat for a ground that is not there"""
		pose = {**fn(t), **turning(t)}
		k = smooth((t - .22) / .25) * (1 - .6 * smooth((t - 1.8) / 1.2))
		for i, leg in enumerate(LEGS):
			beat = t * 10.5 + i * 2.1
			pose[leg] = (.04 * k, k * (.20 * math.sin(beat) + (.10 if i < 2 else -.08)), k * (.20 + .14 * math.cos(beat)))
			pose[leg + 'r'] = (k * (46 + 34 * math.sin(beat + .8)), 0, 0)
		return {**pose, **(rider(t) if rider else {})}
	return Ride('Swept', long, fight)
