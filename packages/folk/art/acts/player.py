"""
Who plays a scene: one of the folk's own rigs, posed as `motion.Actor` poses it, with a few more things a pose can say. A cutscene is about
places outside of the body (the ground, somebody's collar, one's own knee), and every body is of another size: so a pose says *where*, and
the limbs are bent to it.

What a pose may say beside `motion.BASE` (hands are said by the middle of the fist; `r…` the right one, `l…` the left):
- `rworld`, `lworld` (how much, to the left, forward, up) in metres from where the person stands
- `rhead`, `lhead`   (how much, outward, forward, up) from the middle of the head, in heads
- `rchest`, `lchest` (how much, outward, forward, up) from the middle of the chest, in arms
- `rknee`, `lknee`   (how much, outward, forward, up) from the knee of that side, in legs
- `rhang`, `lhang`   (how much,) the arm hangs straight down, however the body lies
- `rkneel`, `lkneel` (how much, how far the knee points outward) that knee is on the ground under or before the hip, the shin flat behind
- `rleg`, `lleg`     (how much, thigh forward, outward, knee bent) in degrees from the hips: a leg that carries nothing
- `rpoint` (how much, outward, forward, up) which way the thumb points, and what is held with it, however the body is bent
- `way`, `lway`, `rway` (degrees to the left) which way the body, the left and the right foot are turned from where the person faces
- `floor` 1: nothing of the body goes into the ground (0: it is carried)
Hands are kept out of the person's own trunk and head, whatever the pose says: "on the chest" may be said a little too deep.
"""
import math
from mathutils import Quaternion, Vector
from motion import BASE, D, Clip, add, gait, keys, smooth

SIDES = (('.l', 'l', 1), ('.r', 'r', -1))
PLACES = ('world', 'head', 'chest', 'knee', 'hang')
MORE = dict(
	rworld=(0, 0, 0, 0), lworld=(0, 0, 0, 0), rhead=(0, 0, 0, 0), lhead=(0, 0, 0, 0), rchest=(0, 0, 0, 0), lchest=(0, 0, 0, 0),
	rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), rhang=(0,), lhang=(0,), rkneel=(0, 0), lkneel=(0, 0), rleg=(0, 0, 0, 0), lleg=(0, 0, 0, 0),
	rpoint=(0, 0, 1, 0), way=(0,), lway=(0,), rway=(0,), floor=(1,), lids=(0, 0, 0))
# how a person stands with nothing in the hands and nothing to do
FREE = dict(BASE, hip=(0, 0, -.025), hipr=(1, -6, 0), spn=(1, 2, 0), cst=(3, 2, 0), hed=(-2, 3, 0), rh=(.22, .10, -.92), lh=(.22, .14, -.92),
	rp=(.6, -.8, -.2), lp=(.6, -.8, -.2), lf=(.03, .08, 0), rf=(.05, -.07, 0), lfr=(0, 8, 0), rfr=(0, 20, 0))
# how thick a grown body is about its joints, in metres: what keeps it off the ground
THICK = dict(hips=.125, spine=.12, chest=.12, neck=.08)
GROWN = .79
FIST = .055


def upright(turned): return Quaternion((0, 0, 1), D(turned))


class Player:
	"""`actor`: the one the person's own clips are made with. `base`: how he stands here"""
	def __init__(self, actor, base):
		self.actor, self.rig = type(actor)(actor.rig), actor.rig
		self.base = {**MORE, **base}
		self.actor.base = self.base
		self.size = self.rig.leg / GROWN
		self.beast = hasattr(self.rig, 'legs')

	# ------------------------------------------------------------ a pose
	def pose(self, said):
		pose = {**self.base, **said}
		# (who was modelled grinning does not grin in a film: `heads/sober.py`)
		for joint, more in getattr(self.rig, 'sober', {}).items(): pose[joint] = add(pose.get(joint, (0,) * len(more)), more)
		self.turn_feet(pose)
		made = self.actor.pose(pose)
		if self.kneels(pose):
			self.kneel(pose, made)
			made = self.actor.pose(pose)
		if pose['floor'][0] > 0:
			low = self.under(made)
			if low > 0:
				pose['hip'] = add(pose['hip'], (0, 0, low * pose['floor'][0] / self.rig.leg))
				made = self.actor.pose(pose)
				if self.kneels(pose):
					self.kneel(pose, made)
					made = self.actor.pose(pose)
		if pose['rpoint'][0] > 0 or any(pose[k + what][0] > 0 for k in 'lr' for what in PLACES):
			for _ in range(2):
				self.reach(pose, made)
				made = self.actor.pose(pose)
		for _ in range(2):
			if not self.clear_hands(pose, made): break
			made = self.actor.pose(pose)
		self.loose_legs(pose, made)
		return self.turned(made, pose['way'][0])

	def turn_feet(self, pose):
		"""Feet that are turned otherwise than the body: they stay where they stand while it turns over them"""
		for s, k, x in SIDES:
			by = pose[k + 'way'][0] - pose['way'][0]
			if abs(by) < 1e-6: continue
			rest, off = self.rig['foot' + s], pose[k + 'f']
			at = Vector((rest.x + x * off[0] * self.rig.leg, rest.y - off[1] * self.rig.leg, 0))
			moved = upright(by) @ at - Vector((rest.x, rest.y, 0))
			pose[k + 'f'] = (x * moved.x / self.rig.leg, -moved.y / self.rig.leg, off[2])
			pose[k + 'fr'] = add(pose[k + 'fr'], (0, x * by, 0))

	def turned(self, made, way):
		if abs(way) < 1e-6: return made
		world, place = made
		q = upright(way)
		root = world['root'].copy()
		world = {name: q @ turn for name, turn in world.items()}
		world['root'] = root
		return world, {name: q @ at for name, at in place.items()}

	# ------------------------------------------------------------ the ground
	def under(self, made):
		"""How deep the trunk or the head is in the ground"""
		world, place = made
		low = max(thick * self.size - place[joint].z for joint, thick in THICK.items())
		tall = self.rig.headhigh
		head = place['head'] + world['head'] @ Vector((0, -tall * .05, tall * .48))
		return max(low, tall * .46 - head.z)

	def kneels(self, pose): return pose['rkneel'][0] > 0 or pose['lkneel'][0] > 0

	def kneel(self, pose, made):
		"""The foot is put where the knee comes to the ground"""
		world, place = made
		rig = self.rig
		thigh = (rig['lowerleg.l'] - rig['upperleg.l']).length
		shin = (rig['foot.l'] - rig['lowerleg.l']).length
		for s, k, x in SIDES:
			much, outward = pose[k + 'kneel']
			if much <= 0: continue
			hip = place['upperleg' + s]
			heel, out, roll = pose[k + 'fr']
			pad = .060 * self.size
			sole = rig['foot' + s].z * (.75 if heel > 100 else 1.5)
			fall = min(max(hip.z - pad, 0), thigh * .995)
			ahead = upright(x * outward + pose['hipr'][1]) @ Vector((0, -1, 0))
			knee = hip + ahead * math.sqrt(thigh * thigh - fall * fall)
			knee.z = pad
			ankle = knee - ahead * math.sqrt(max(shin * shin - (sole - pad) ** 2, 0))
			ankle.z = sole
			rest, toe = rig['foot' + s], rig['toes' + s]
			flat = upright(x * out)
			q = flat @ Quaternion((0, 1, 0), D(x * roll)) @ Quaternion((1, 0, 0), D(heel))
			pivot = Vector((rest.x, toe.y, .01)) if heel > 0 else Vector((rest.x, rest.y + .05, 0))
			stood = rest + flat @ (pivot - rest) + q @ (rest - pivot)
			off = (ankle - stood) / rig.leg
			there = (x * off.x, -off.y, off.z)
			was = pose.setdefault(k + 'stood', pose[k + 'f'])
			pose[k + 'f'] = tuple(a + (b - a) * much for a, b in zip(was, there))

	# ------------------------------------------------------------ the hands
	def reach(self, pose, made):
		"""Where a hand is said to be by something else than its shoulder, as its shoulder has it"""
		world, place = made
		rig, chest = self.rig, world['chest']
		tall = rig.headhigh
		face = place['head'] + world['head'] @ Vector((0, -tall * .10, tall * .45))
		heart = place['chest'].lerp(place['neck'], .45)
		much, out, ahead, up = pose['rpoint']
		if much > 0:
			way = chest.inverted() @ Vector((-out, -ahead, up)).normalized()
			said = pose.setdefault('rwsaid', pose['rw'])
			pose['rw'] = tuple(a + (b - a) * much for a, b in zip(said, (-way.x, -way.y, way.z)))
		for s, k, x in SIDES:
			if 'handslot' + s not in place: continue
			shoulder = place['upperarm' + s]
			fist = place['handslot' + s] - place['hand' + s]
			side = lambda said: Vector((x * said[1], -said[2], said[3]))
			there = pose[k + 'world']
			goals = (
				(there[0], Vector((there[1], -there[2], there[3])) - fist),
				(pose[k + 'head'][0], face + world['head'] @ side(pose[k + 'head']) * tall - fist),
				(pose[k + 'chest'][0], heart + chest @ side(pose[k + 'chest']) * rig.arm - fist),
				(pose[k + 'knee'][0], place['lowerleg' + s] + side(pose[k + 'knee']) * rig.leg - fist),
				(pose[k + 'hang'][0], shoulder + Vector((0, 0, -rig.arm * .97))))
			said = pose.setdefault(k + 'said', pose[k + 'h'])
			for much, goal in goals:
				if much <= 0: continue
				if pose['floor'][0] > 0: goal.z = max(goal.z, .035 * self.size)
				local = chest.inverted() @ (goal - shoulder) / rig.arm
				said = tuple(a + (b - a) * much for a, b in zip(said, (x * local.x, -local.y, local.z)))
			pose[k + 'h'] = said

	def clear_hands(self, pose, made):
		"""Hands out of the trunk and the head, and off the ground: each is moved to where it touches. Whether any was"""
		world, place = made
		moved = False
		for s, k, x in SIDES:
			if 'handslot' + s not in place: continue
			fist = place['handslot' + s]
			out = self.out_of_trunk(world, place, fist)
			tall = self.rig.headhigh
			middle = place['head'] + world['head'] @ Vector((0, -tall * .06, tall * .46))
			off = out - middle
			round_ = tall * .50 + FIST * self.size * .6
			if 1e-4 < off.length < round_: out = middle + off.normalized() * round_
			if pose['floor'][0] > 0: out.z = max(out.z, FIST * .8 * self.size)
			by = out - fist
			if by.length < .002: continue
			moved = True
			local = world['chest'].inverted() @ by / self.rig.arm
			pose[k + 'h'] = add(pose[k + 'h'], (x * local.x, -local.y, local.z))
		return moved

	def out_of_trunk(self, world, place, at):
		"""The nearest place outside of the trunk, as it is thick at that height (`Swing.clear` does it so for cloth)"""
		rig, rows = self.rig, getattr(self.rig, 'trunk', None)
		if not rows: return at.copy()
		by = FIST * self.size + .012
		for joint in ('chest', 'spine', 'hips'):
			local = rig[joint] + world[joint].inverted() @ (at - place[joint])
			if local.z >= rig[joint].z - .02 or joint == 'hips': break
		if not rows[0][0] - by < local.z < rows[-1][0] + by * .5: return at.copy()
		step = rows[1][0] - rows[0][0]
		i = min(max(int((local.z - rows[0][0]) / step), 0), len(rows) - 2)
		t = min(max((local.z - rows[i][0]) / step, 0), 1)
		wide, front, back, middle = (a + (b - a) * t for a, b in zip(rows[i][1:], rows[i + 1][1:]))
		deep = (back if local.y > middle else front) + by
		across, ahead = local.x / (wide + by), (local.y - middle) / deep
		far = math.hypot(across, ahead)
		if far >= 1 or far < 1e-4: return at.copy()
		local = Vector((across / far * (wide + by), middle + ahead / far * deep, local.z))
		return place[joint] + world[joint] @ (local - rig[joint])

	# ------------------------------------------------------------ legs that carry nothing
	def loose_legs(self, pose, made):
		world, place = made
		rig = self.rig
		for s, k, x in SIDES:
			much, forward, outward, bent = pose[k + 'leg']
			if much <= 0: continue
			thigh = world['hips'] @ Quaternion((0, 1, 0), D(-x * outward)) @ Quaternion((1, 0, 0), D(-forward))
			shin = thigh @ Quaternion((1, 0, 0), D(bent))
			foot = shin @ Quaternion((1, 0, 0), D(28))
			for joint, turn, before in (('upperleg', thigh, 'hips'), ('lowerleg', shin, 'upperleg' + s), ('foot', foot, 'lowerleg' + s), ('toes', foot, 'foot' + s)):
				was = world[joint + s]
				world[joint + s] = was.slerp(turn if was.dot(turn) >= 0 else -turn, much)
				place[joint + s] = place[before] + world[before] @ (rig[joint + s] - rig[before])
			if pose['floor'][0] > 0:
				self.lift_leg(made, s, 'upperleg', 'lowerleg', .062 * self.size)
				self.lift_leg(made, s, 'lowerleg', 'foot', rig['foot' + s].z * .75)

	def lift_leg(self, made, s, joint, end, least):
		"""A knee, or an ankle, that went into the ground is laid on it"""
		world, place = made
		along = place[end + s] - place[joint + s]
		if place[end + s].z >= least: return
		up = min((least - place[joint + s].z) / along.length, .98)
		flat = Vector((along.x, along.y, 0))
		if flat.length < 1e-4: return
		q = along.rotation_difference(flat.normalized() * math.sqrt(1 - up * up) + Vector((0, 0, up)))
		legs = ('upperleg', 'lowerleg', 'foot', 'toes')
		for before, name in zip(legs, legs[1:]):
			if legs.index(before) < legs.index(joint): continue
			world[before + s] = q @ world[before + s]
			place[name + s] = place[before + s] + world[before + s] @ (self.rig[name + s] - self.rig[before + s])
		world['toes' + s] = q @ world['toes' + s]


# ------------------------------------------------------------------ no joint snaps
LIMBS = tuple(joint + s for joint in ('upperarm', 'lowerarm', 'hand', 'upperleg', 'lowerleg', 'foot') for s in ('.r', '.l'))


def apart(a, b): return math.degrees(2 * math.acos(min(1, abs(a.dot(b)))))


def unsnapped(clip, most=620):
	"""
	Where a wrist or an elbow would go over to its other side within a frame (both are ways to be where it is said to be), it is given the time
	such a turn takes: no joint turns more than `most` degrees a second there. After `clip.bake`
	"""
	frames, fps = clip.frames, clip.fps
	count = len(frames) - 1
	for joint in LIMBS:
		if joint not in frames[0][0]: continue
		turns = [local[joint].normalized() for local, _ in frames]
		at = (lambda i: turns[i % count]) if clip.loop else (lambda i: turns[min(max(i, 0), count)])
		for i in range(count):
			if apart(at(i), at(i + 1)) * fps <= most * 1.6: continue
			a, b = i, i + 1
			while b - a < count - 2 and apart(at(a), at(b)) * 1.5 * fps / (b - a) > most:
				if clip.loop or a > 0: a -= 1
				if clip.loop or b < count: b += 1
				if not clip.loop and a == 0 and b == count: break
			first, last = at(a).copy(), at(b).copy()
			if first.dot(last) < 0: last = -last
			for j in range(a + 1, b):
				q = (j - a) / (b - a)
				turns[j % count if clip.loop else j] = first.slerp(last, q * q * (3 - 2 * q))
			if clip.loop: turns[count] = turns[0]
		for (local, _), turn in zip(frames, turns): local[joint] = turn
	return clip


# ------------------------------------------------------------------ cloth that goes on from clip to clip
# which begins where which ends. (The body does by itself: its poses are the same ones)
FOLLOWS = '''Kneel_Down Kneel_Idle Kneel_Up | OneKnee_Down OneKnee_Idle OneKnee_Up | Sit_Down Sit_Fire Sit_Up | Collapse Collapsed Collapsed_Up Kneel_Idle | Cover_Face Weep Uncover_Face
| Cower_Down Cower_Idle Cower_Up | Free_CrossArms Free_ArmsCrossed Free_UncrossArms | Talk_CrossArms Talk_ArmsCrossed Talk_UncrossArms | Free_TurnBack Free_BackTurned Free_TurnToFace
| Talk_TurnBack Talk_BackTurned Talk_TurnToFace | Shoved_Down Fallen_Idle Fallen_Up | Fallen_Idle Helped_Up | Wheel_Start Wheel_Turn | Pick_Up Holds_Small Set_Down | Read_Letter Drop_Letter
| Chained_Stand Chains_Off | Sleep Wake | OneKnee_Idle Light_Fire | OneKnee_Idle Hand_Over_Ash | OneKnee_Idle Touch_Child | Grab_Collar Grab_Hold Grab_LetGo | Grabbed Grabbed_Hold Grabbed_LetGo
| Turn_Body Close_Eyes | Turned_Body Eyes_Closed | Hold_Dying Hold_Dies Hold_Dead Lay_Down Close_Eyes | Dying_Held Dying_Dies Dead_Held Laid_Down Eyes_Closed | Bound_Kneel Executed | Carry_Arms Put_To_Bed | Carried_Arms Put_In_Bed
| Guard_Shaking Guard_GivesWay | Rise_Dead_1 Idle_Dead | Rise_Dead_2 Idle_Dead | Rise_Dead_3 Idle_Dead'''


def join(clips, chains):
	"""Cloth hangs otherwise at the end of the one than as the other begins: whichever of the two is no loop is led to it, over a second at most"""
	found = {clip.name: clip for clip in clips}
	swinging = [joint for chain in chains for joint in chain['joints']]
	for line in FOLLOWS.split('|'):
		names = line.split()
		for before, after in zip(names, names[1:]):
			if before not in found or after not in found: continue
			one, two = found[before], found[after]
			if two.loop and one.loop: continue
			changed = one if two.loop else two
			there = two.frames[0][0] if two.loop else one.frames[-1][0]
			frames = changed.frames[::-1] if two.loop else changed.frames
			over = max(int(min(1.0, changed.long * .45) * changed.fps), 1)
			for i, (local, _) in enumerate(frames[:over]):
				much = 1 - smooth(i / over)
				for joint in swinging:
					was, aim = local[joint], there[joint]
					local[joint] = was.slerp(aim if was.dot(aim) >= 0 else -aim, much)


# ------------------------------------------------------------------ saying what is played
class Person:
	"""
	Somebody clips are made for. `base` is how they stand as a clip begins and ends; `hand` is the hand they talk with ('r', or the left one
	where the right holds something), `side` 1 or -1 with it, for turns that go with that hand
	"""
	def __init__(self, player, held, free, own=()):
		self.player, self.free, self.held, self.own = player, free, held, own
		self.death = next((clip for clip in own if clip.name == 'Death_A'), None)
		self.base = player.base
		right, left = 'handslot.r' in held and not free, 'handslot.l' in held and not free
		self.hand = 'l' if right and not left else 'r'
		self.other = 'r' if self.hand == 'l' else 'l'
		self.side = 1 if self.hand == 'r' else -1
		self.full = {'r': right, 'l': left}

	def by(self, forward=0, turn=0, lean=0): return (forward, turn * self.side, lean * self.side)

	def body(self, **turns):
		"""Turns laid over how they stand (`hip`, `hipr`, `spn`, `cst`, `hed`), said for somebody who talks with the right hand"""
		return {name: add(self.base[name], (more[0] * self.side, more[1], more[2]) if name == 'hip' else self.by(*more)) for name, more in turns.items()}

	def one(self, at, thumb=None, along=None, elbow=None, hand=None):
		"""The hand they talk with: where it is, which way its thumb and its knuckles point (left out: straight on from the arm)"""
		k = hand or self.hand
		said = {k + 'h': at}
		if k == 'l':
			said['grip'] = (0,)
			# (what both hands held is stood upright beside him, out of the way of the hand that speaks; who rests it low and to the side leaves it there)
			low = self.base['rw'][2] < 0
			if self.base['grip'][0] and not self.free: said.update(rh=(.38, .30, -.60) if low else (.42, .30, -.60), rw=(.80, .42, -.42) if low else (.06, .22, .97))
		if elbow: said[k + 'p'] = elbow
		if thumb:
			said[k + 'w'] = thumb
			said[k + 'e'] = along or (0, 1, 0)
			said[k + 'free'] = (0,)
		return said

	def two(self, at, thumb=None, along=None, elbow=None):
		"""The other hand: as said where it is empty; where it holds something it keeps that as it was, and moves a little"""
		k = self.other
		if not self.full[k]: return self.one(at, thumb, along, elbow, k)
		was = self.base[k + 'h']
		return {k + 'h': tuple(a + (b - a) * .28 for a, b in zip(was, at))}


def living(person, fn, long, deep=1.0, slow=3.2):
	"""He breathes under it, and no part of him is ever quite still"""
	base = person.base
	breaths = max(1, round(long / slow))
	def alive(t):
		pose = dict(fn(t))
		x = math.tau * t / long
		air = math.sin(x * breaths)
		pose['cst'] = add(pose.get('cst', base['cst']), (-1.7 * deep * air, .7 * math.sin(x * 2), 0))
		pose['spn'] = add(pose.get('spn', base['spn']), (.6 * deep * air, 0, .5 * math.sin(x)))
		pose['hed'] = add(pose.get('hed', base['hed']), (1.0 * deep * air, 1.0 * math.sin(x * 3), .8 * math.sin(x * 2)))
		for k in 'rl':
			pose[k + 'sh'] = add(pose.get(k + 'sh', base[k + 'sh']), (0, 2.2 * deep * air))
		return pose
	return alive


# the head goes first, the hands come last: so much sooner or later than the body, in seconds
LATE = dict(hed=-.045, nck=-.03, hip=-.02, hipr=-.02, cst=.02, rh=.045, lh=.055, rw=.075, lw=.085, re=.075, le=.085)


def flowing(fn, long):
	"""No two parts of a body set out at the same moment"""
	def later(t):
		pose = fn(t)
		ends = max(0, min(1.0, t / .15, (long - t) / .15))
		for name, by in LATE.items():
			if name in pose and ends: pose[name] = fn(min(max(t - by * ends, 0), long))[name]
		return pose
	return later


def keep_places(said, named):
	"""A hand that lets go of a place does not wander to another while it lets go: where a place counts for nothing, it is still said to be there"""
	for key in named:
		if key[1:] not in PLACES + ('leg', 'kneel', 'point') or key == 'rhang' or key == 'lhang': continue
		at = [i for i, (_, pose) in enumerate(said) if key in pose]
		meant = [i for i in at if said[i][1][key][0] > 0]
		if not meant: continue
		for i in at:
			if said[i][1][key][0] > 0: continue
			before = [j for j in meant if j < i]
			like = said[before[-1] if before else meant[0]][1][key]
			said[i] = (said[i][0], {**said[i][1], key: (0, *like[1:])})


def act(person, name, long, *moments, start=None, end='start', deep=1.0, slow=3.2, marks=(), loose=True, hit=None):
	"""
	A clip done once: `moments` are (second, what has changed by then). It begins at `start` (how they stand), and ends there too, or at
	`end` (a pose; None: as the last moment is, and what that does not say as they stand)
	"""
	start = {**person.base, **(start or {})}
	last = {**person.base, **moments[-1][1]} if end is None else start if end == 'start' else {**person.base, **end}
	named = {key for _, pose in moments for key in pose} | {key for key in last if last[key] != start.get(key)}
	# (a joint of one's own, a claw or a jaw, that is said nowhere is as it was modelled)
	shapes = {key: value for _, pose in moments for key, value in pose.items()}
	modelled = {key: (0,) * len(value) if isinstance(value, tuple) else 0 for key, value in {**start, **last, **shapes}.items()}
	start = {**{key: modelled[key] for key in named}, **start}
	last = {**{key: modelled[key] for key in named}, **last}
	said = [(0, {key: start[key] for key in named}), *(moment for moment in moments if moment[0] < long), (long, {key: last[key] for key in named})]
	keep_places(said, named)
	told = keys(*said)
	steady = {key: value for key, value in start.items() if key not in named and value != person.base.get(key)}
	fn = lambda t: {**steady, **told(t)}
	if loose: fn = flowing(fn, long)
	return Clip(name, long, living(person, fn, long, deep, slow), hit=hit, marks=marks)


def lasting(person, name, long, pose, more=None, deep=1.0, slow=3.2, marks=(), speed=0.0, wind=0.0):
	"""A clip that goes on and on: a pose, and `more(turn, held)` laid over it, `turn` going round once a lap (0 to tau)"""
	held = {**person.base, **pose}
	def fn(t): return {**pose, **(more(math.tau * t / long, held) if more else {})}
	return Clip(name, long, living(person, fn, long, deep, slow), True, marks=marks, speed=speed, wind=wind)


def striding(person, name, long, pose=None, more=None, marks=None, deep=1.0, blow=True, **steps):
	"""A walk (`motion.gait`), two steps to a lap: `pose` is laid over the walk's own, `more(turn, pose)` after it. It keeps to its place: `speed`
	is how fast it would go"""
	fn, speed = gait(person.player, long, **steps)
	fixed = pose or {}
	def walk(t):
		said = {**fn(t), **fixed}
		if more: said.update(more(math.tau * t / long, {**person.base, **said}))
		return said
	steps_ = [('foot', long * .06), ('foot', long * .56)] if marks is None else marks
	return Clip(name, long, living(person, walk, long, deep), True, marks=steps_, speed=speed, wind=speed if blow else 0)


def made_by(person, makers):
	"""The clips of many makers, each knowing what its maker says of it (which is what `ACTING.md` says)"""
	made = []
	for make in makers:
		clips = make(person)
		for clip in clips if isinstance(clips, list) else [clips] if clips else []:
			clip.about, clip.part = ' '.join((make.__doc__ or '').split()), make.__module__.split('.')[-1]
			made.append(clip)
	return made


# ------------------------------------------------------------------ poses that many clips share
def on_thigh(out=0, back=.17, up=.11): return (1, out, -back, up)


# on both knees, the hands on the thighs
KNEEL = dict(hip=(0, -.04, -.585), hipr=(2, 0, 0), spn=(5, 0, 0), cst=(9, 0, 0), hed=(12, 0, 0), rkneel=(1, 8), lkneel=(1, 8), rfr=(135, 2, 0), lfr=(135, 2, 0),
	rknee=on_thigh(), lknee=on_thigh(), rp=(1, -.5, 0), lp=(1, -.5, 0))
# sitting back on the heels
HEELS = dict(KNEEL, hip=(0, -.16, -.80), hipr=(5, 0, 0), spn=(7, 0, 0), cst=(9, 0, 0))
# on the right knee, the left foot before him
ONE_KNEE = dict(hip=(0, -.02, -.56), hipr=(3, -6, 0), spn=(5, 2, 0), cst=(9, 4, 0), hed=(6, 2, 0), rkneel=(1, 6), rfr=(82, 4, 0), lf=(.05, .40, 0), lfr=(0, 8, 0),
	lknee=(1, -.02, -.05, .09), rknee=on_thigh(.04), rp=(1, -.4, 0), lp=(1, -.3, 0))
# on the back, the arms beside the body: where somebody lies
LYING = dict(hip=(0, .02, -.99), hipr=(-89, 0, 0), spn=(0, 0, 0), cst=(-1, 0, 0), hed=(4, 0, 0), lleg=(1, 3, 5, 5), rleg=(1, 1, 7, 3), rh=(.42, -.10, -.86), lh=(.44, -.10, -.84), rp=(1, -.3, 0), lp=(1, -.3, 0))
# on the face
PRONE = dict(hip=(0, .10, -.99), hipr=(88, 0, 0), spn=(0, 0, 0), cst=(-2, 0, 0), hed=(-6, 62, 0), lleg=(1, -2, 6, 4), rleg=(1, 4, 12, 16), rh=(.72, .02, .30), lh=(.40, -.12, -.84), rp=(1, .2, 0), lp=(1, .2, 0))


def moved(pose, left=0, forward=0, base=FREE):
	"""The same pose, so many legs further to the left and forward, feet and all"""
	hip, l, r = (pose.get(name, base[name]) for name in ('hip', 'lf', 'rf'))
	return dict(pose, hip=add(hip, (left, forward, 0)), lf=add(l, (left, forward, 0)), rf=add(r, (-left, forward, 0)))
