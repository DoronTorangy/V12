"""
How the Dreadmarrow move. The great ones never hurry: a hand held out, a slow turn of the head, a blow like the closing of a book. The common ones
have no legs: they haul themselves along by their claws, one after the other, the smoke of them dragging behind (`Creeper`).
"""
import math
import os

from motion import *

# (their pictures as fine as the heroes' are, or small while something is tried: `FOLK_HERO`)
FULL = int(os.environ.get('FOLK_HERO') or 2048) >= 2048
sin, cos = math.sin, math.cos


def swell(x, a=.25, b=.25):
	"""0 to 1 and back over a stretch of time said as 0 to 1"""
	return smooth(x / a) * (1 - smooth((x - 1 + b) / b)) if 0 < x < 1 else 0.0


def toward(a, b, k):
	return tuple(x + (y - x) * k for x, y in zip(a, b))


# ------------------------------------------------------------ the lord of them
def lord(rig):
	a = Actor(rig, hip=(0, 0, -.045), hipr=(0, -10, 0), spn=(1, 3, 0), cst=(2, 3, 0), nck=(2, 0, 0), hed=(3, 6, 0), rh=(.42, .06, -.88), rw=(.30, .62, -.60), rfree=(.35,), rp=(.6, -.8, -.2),
		lh=(.36, .22, -.80), lfree=(1,), lp=(.7, -.6, -.3), lf=(.04, .13, 0), rf=(.05, -.12, 0), lfr=(0, 8, 0), rfr=(0, 20, 0), lk=(.10,), rk=(.12,), wing=(0, 0, 0), wingmid=(0, 0, 0), wingtip=(0, 0, 0), tailroot=(0, 0, 0))
	b = a.base
	LAP = 9.0

	def rest(t):
		breath = t / 4.5 * math.tau
		s, late = sin(breath), sin(breath - .8)
		tail = sin(t / 3 * math.tau)
		p = dict(hip=add(b['hip'], (.012 * sin(t / LAP * math.tau), 0, -.005 * (1 - cos(breath)))), cst=add(b['cst'], (-1.8 * s, 1.0 * late, 0)), nck=add(b['nck'], (.8 * s, 0, 0)), hed=add(b['hed'], (1.0 * late, 3 * sin(t / LAP * math.tau), 0)),
			rh=add(b['rh'], (.006 * s, .008 * late, .012 * s)), lh=add(b['lh'], (.012 * s, .02 * late, .014 * late)), wing=(1.5 * s, 2 * late, 0), wingmid=(2.0 * late, 0, 0), wingtip=(2.5 * s, 0, 0), tailroot=(3 * late, 16 * tail, 0))
		# (what he holds stirs: he looks down at it, and it is still again)
		x = (t - 1.2) / 2.6
		e = swell(x, .20, .30)
		if e:
			shake = sin(t * 34) * math.exp(-((x - .22) / .12) ** 2)
			p['rw'] = add(b['rw'], (.12 * shake + .10 * e, .05 * shake, .16 * e + .10 * shake))
			p['rh'] = add(p['rh'], (.02 * shake, .10 * e, .07 * e + .02 * shake))
			p['hed'] = add(p['hed'], (15 * e, -30 * e, -7 * e))
			p['nck'] = add(p['nck'], (6 * e, -8 * e, 0))
		# (the wing is stretched and laid again; he lifts his chin and listens)
		y = (t - 5.4) / 2.8
		w = swell(y, .35, .40)
		if w:
			p['wing'] = add(p['wing'], (4 * w, -16 * w, 20 * w))
			p['wingmid'] = add(p['wingmid'], (-8 * w, -6 * w, 10 * w))
			p['wingtip'] = add(p['wingtip'], (-14 * w + 4 * sin(t * 9) * w, 0, 8 * w))
			p['hed'] = add(p['hed'], (-7 * w, 18 * w, 11 * w))
			p['cst'] = add(p['cst'], (-3 * w, 4 * w, 0))
			p['lh'] = add(p['lh'], (.02 * w, .07 * w, .10 * w))
		return p

	idle = Clip('Idle_A', LAP, rest, True)
	walk = gliding(a, 'Walking_A', 1.55, .86, .62, lift=.13, lean=2)
	run = gliding(a, 'Running_A', 1.08, 1.42, .50, lift=.20, lean=8)
	return a, [idle, walk, run, *lord_blows(a), *lord_casts(a), lord_hit(a), lord_dies(a), rises(a), lord_salutes(a)]


def gliding(a, name, long, reach, stand, lift, lean):
	"""He walks as if the ground were coming to him: the upper body all but still"""
	b = a.base
	step, speed = gait(a, long, reach, stand, lift, bounce=.012, crouch=.05, lean=lean, sway=4, twist=3, arms=.05, heel=26, roll=1.5)

	def fn(t):
		p = step(t)
		x = t / long * math.tau
		p['rh'] = add(b['rh'], (.02, -.06 + .03 * sin(x), .02))
		p['wing'] = (-6 + 2 * sin(2 * x), 6, -8)
		p['wingmid'] = (-6 + 3 * sin(2 * x - .6), 0, -4)
		p['tailroot'] = (6, 13 * sin(x), 0)
		return p

	return Clip(name, long, fn, True, speed=speed, wind=speed * .6)


def whole(b, *names):
	names = names or ('hip', 'hipr', 'spn', 'cst', 'nck', 'hed', 'rh', 'lh', 'rw', 'rp', 'lp', 'lf', 'rf', 'lfr', 'rfr', 'rfree', 'lfree', 'wing', 'wingmid', 'wingtip', 'tailroot', 'jaw')
	return {name: b[name] for name in names if name in b}


def lord_blows(a):
	b = a.base
	home = whole(b)
	# (from low at his side, across, one hand: no more of him moves than has to)
	slash = keys((0, home),
		(.34, dict(hip=add(b['hip'], (-.02, -.06, -.02)), hipr=(0, -26, 0), spn=(0, -10, 0), cst=(-2, -28, -4), hed=(2, 46, 0), rh=(.78, -.30, -.42), rw=(.55, -.70, -.35), rp=(.8, -.5, 0), rfree=(0,), lh=(.10, .40, -.62), wing=(0, -10, 10), tailroot=(0, 26, 0))),
		(.48, dict(cst=(-3, -32, -4), rh=(.80, -.36, -.34), rw=(.50, -.80, -.20), lf=(.02, .22, .08))),
		(.60, dict(hip=add(b['hip'], (.02, .20, -.10)), hipr=(6, 20, 0), spn=(4, 12, 0), cst=(8, 26, 6), hed=(-8, -40, 0), rh=(.10, .92, -.02), rw=(-.20, .96, .16), lf=(.02, .38, 0), rf=(.04, -.20, 0), rfr=(26, 16, 0), lh=(.44, -.10, -.66))),
		(.72, dict(hip=add(b['hip'], (.03, .22, -.12)), hipr=(8, 30, 0), cst=(8, 36, 8), rh=(-.42, .66, .26), rw=(-.82, .40, .40), tailroot=(0, -24, 0), wing=(0, 12, -6))),
		(1.0, dict(cst=(7, 34, 8), rh=(-.42, .62, .24), rw=(-.84, .34, .42), lf=(.02, .38, 0), rf=(.04, -.20, 0))),
		(1.30, dict(lf=(.03, .24, .04), rf=(.05, -.15, 0), rfr=(8, 20, 0))), (1.55, home))
	# (lifted with no haste over his head, and let fall)
	fall_ = keys((0, home),
		(.46, dict(hip=add(b['hip'], (0, -.08, .02)), hipr=(-3, -14, 0), spn=(-6, -4, 0), cst=(-16, -12, 0), hed=(12, 20, 0), rh=(.26, .06, .84), rw=(.10, -.50, .84), rp=(1, 0, 0), rfree=(0,), lh=(.52, .46, -.30), wing=(-8, -14, 26), wingmid=(-6, 0, 10), rf=(.05, -.20, 0))),
		(.62, dict(cst=(-19, -13, 0), rh=(.26, -.02, .88), rw=(.10, -.72, .66), lf=(.03, .22, .10))),
		(.74, dict(hip=add(b['hip'], (0, .24, -.20)), hipr=(14, 6, 0), spn=(12, 4, 0), cst=(24, 10, 0), hed=(-24, -10, 0), rh=(.04, .90, -.24), rw=(0, .92, .20), lf=(.03, .42, 0), rf=(.06, -.22, 0), rfr=(34, 20, 0), lh=(.60, -.16, -.40), wing=(10, 10, -16), wingmid=(8, 0, -8))),
		(.84, dict(hip=add(b['hip'], (0, .25, -.24)), cst=(28, 10, 0), rh=(.02, .84, -.44), rw=(0, .95, -.10))),
		(1.16, dict(cst=(27, 10, 0), rh=(.02, .84, -.43), lf=(.03, .42, 0), rf=(.06, -.22, 0))),
		(1.46, dict(lf=(.04, .24, .04), rf=(.06, -.16, 0), rfr=(8, 22, 0))), (1.70, home))
	return [Clip('Melee_2H_Attack_Slice', 1.55, slash, hit=.60), Clip('Melee_2H_Attack_Chop', 1.70, fall_, hit=.76)]


def lord_casts(a):
	b = a.base
	home = whole(b)
	# (two fingers and a thumb: it is flicked away like a crumb)
	flick = keys((0, home), (.28, dict(cst=(0, 14, 0), hed=(2, -14, 6), lh=(-.18, .42, .10), lp=(1, .2, -.1))), (.44, dict(cst=(4, -14, 0), hed=(0, 10, -4), lh=(.30, .92, .16), lp=(.9, -.2, -.2), wing=(0, 8, 8))), (.66, dict(lh=(.36, .90, .06))), (1.1, home))
	# (the hand held out, palm up, the head a little to one side: he is asking)
	ask = keys((0, home),
		(.55, dict(hip=add(b['hip'], (0, .05, -.03)), hipr=(4, 10, 0), spn=(5, 4, 0), cst=(9, 6, -3), nck=(4, 0, 0), hed=(6, -6, 13), lh=(.10, .84, -.20), lp=(.7, -.3, -1), lf=(.04, .24, 0), rh=(.50, -.16, -.82), wing=(-6, -10, 16), jaw=(3,))),
		(1.05, dict(lh=(.08, .92, -.12), hed=(4, -4, 15), jaw=(6,))),
		(1.35, dict(lh=(.04, .74, .02), lp=(.9, .1, -.6), cst=(4, 2, 0), hed=(-4, 0, 4), jaw=(0,))),
		(1.60, dict(lh=(.02, .62, .06), lf=(.04, .24, 0))), (2.0, home))
	# (both arms open and the wing with them; what lies there gets up)
	order = keys((0, home),
		(.50, dict(hip=add(b['hip'], (0, -.03, -.08)), spn=(8, 0, 0), cst=(16, 0, 0), hed=(16, 0, 0), rh=(.24, .46, -.72), lh=(.22, .50, -.70), rw=(.10, .80, -.40), wing=(-10, 14, -18), wingmid=(-10, 0, -10))),
		(1.00, dict(hip=add(b['hip'], (0, .02, .02)), spn=(-6, 0, 0), cst=(-15, 0, 0), nck=(-6, 0, 0), hed=(-14, 0, 0), rh=(.86, .16, .34), lh=(.86, .18, .36), rw=(.55, .10, .80), rfree=(0,), wing=(6, -26, 34), wingmid=(-10, -10, 22), wingtip=(-16, 0, 14), jaw=(16,), tailroot=(-14, 0, 0))),
		(1.60, dict(rh=(.88, .10, .40), lh=(.88, .12, .42), cst=(-17, 0, 0), jaw=(14,))),
		(1.95, dict(jaw=(0,), cst=(-6, 0, 0), hed=(-4, 4, 0))), (2.5, home))
	return [Clip('Ranged_Magic_Shoot', 1.1, flick, hit=.44), Clip('Beckon', 2.0, ask, hit=1.10), Clip('Command', 2.5, order, hit=1.0)]


def lord_hit(a):
	"""His head goes round with it. He looks back slowly"""
	b = a.base
	home = whole(b, 'hip', 'cst', 'hed', 'nck', 'rh', 'lh', 'wing', 'jaw')
	return Clip('Hit_A', .62, keys((0, home), (.09, dict(hip=add(b['hip'], (.02, -.05, -.02)), cst=add(b['cst'], (-5, 12, 4)), nck=(-2, 16, 6), hed=(-6, 34, 12), lh=add(b['lh'], (.05, .06, .08)), wing=(-6, -12, 12), jaw=(8,))),
		(.26, dict(hed=(-3, 32, 10), nck=(0, 14, 4), jaw=(0,))), (.62, home)))


def lord_dies(a):
	"""To one knee, as one kneels to a better; then the rest of him"""
	b = a.base
	rig = a.rig
	down = (.17 - rig['hips'].z) / rig.leg
	return Clip('Death_A', 2.9, keys((0, whole(b)),
		(.16, dict(hip=add(b['hip'], (0, -.10, -.05)), cst=(-18, 10, 4), hed=(-20, -8, 0), rh=(.62, .20, -.20), lh=(.55, .30, -.10), wing=(0, -24, 30), jaw=(18,))),
		(.75, dict(hip=(0, .02, -.46), hipr=(6, -6, 0), spn=(8, 0, 0), cst=(16, 0, 0), hed=(14, 0, 0), rh=(.40, .56, -.58), rw=(.05, .20, .95), rfree=(.2,), lh=(.16, .40, -.70), lf=(.04, .26, 0), rf=(.05, -.34, .02), rfr=(50, 14, 0), wing=(-10, 10, -10), jaw=(4,))),
		(1.35, dict(cst=(10, 0, 0), hed=(-10, 14, 10), rh=(.40, .56, -.56))),
		(1.85, dict(hip=(.02, .14, down * .80), hipr=(48, -14, 10), spn=(8, 0, 0), cst=(6, 0, 4), hed=(8, 14, 0), rh=(.66, .34, .20), lh=(.70, .30, .10), rfree=(.8,), lf=(.10, -.10, .02), lfr=(50, 14, 0), rf=(.10, -.50, .02), rfr=(76, 16, 0), wing=(20, 0, -20), wingmid=(10, 0, -16))),
		(2.10, dict(hip=(.03, .22, down), hipr=(84, -14, 6), spn=(2, 0, 0), cst=(2, 0, 2), hed=(-6, 38, 0), rh=(.80, .12, .30), lh=(.78, .06, -.10), lf=(.14, -.40, .02), rf=(.12, -.60, 0), lfr=(80, 20, 0), rfr=(84, 20, 0), wing=(30, 20, -40), wingmid=(16, 0, -30), wingtip=(10, 0, -20))),
		(2.22, dict(hip=(.03, .22, down + .03), hipr=(81, -14, 6))), (2.36, dict(hip=(.03, .22, down), hipr=(85, -14, 6))), (2.9, dict(hed=(-4, 46, 0), jaw=(10,), wing=(34, 20, -46)))))


def rises(a, long=2.6, deep=1.28):
	"""Up out of the ground, the hands first"""
	b = a.base
	leg = a.rig.leg
	under = -a.rig['head'].z * deep / leg
	return Clip('Rise', long, keys((0, {**whole(b), 'hip': (0, 0, under), 'cst': (24, 0, 0), 'hed': (30, 0, 0), 'rh': (.30, .30, .90), 'lh': (.30, .34, .90), 'rfree': (1,)}),
		(long * .25, dict(hip=(0, 0, under * .72), rh=(.40, .40, .82), lh=(.38, .44, .80))),
		(long * .62, dict(hip=(0, 0, under * .22), cst=(18, 0, 0), hed=(12, 0, 0), rh=(.62, .40, -.30), lh=(.60, .44, -.34))),
		(long * .84, dict(hip=(0, 0, -.03), cst=(-8, 0, 0), hed=(-12, 0, 0), rh=b['rh'], lh=b['lh'])), (long, whole(b))))


def lord_salutes(a):
	"""He bows. It is worse than a cry"""
	b = a.base
	home = whole(b)
	bow = dict(hip=add(b['hip'], (0, -.06, -.06)), hipr=(14, 0, 0), spn=(14, 0, 0), cst=(16, 0, 0), hed=(8, 0, 0), lh=(-.34, .52, -.20), lp=(1, .1, 0), rh=(.80, -.10, -.42), rw=(.80, .10, -.40), rf=(.05, -.24, 0), wing=(4, -18, 20), tailroot=(-10, 0, 0))
	return Clip('Cheer', 2.6, keys((0, home), (.7, bow), (1.4, {**bow, 'hed': (2, 6, 0)}), (2.6, home)))


# ------------------------------------------------------------ the common ones, who have no legs
class Creeper(Actor):
	"""
	One whose hands go to places in the world: `rat`/`lat` (how far out, how far forward, how high, in metres) instead of `rh`/`lh`. `rset`/`lset` how much
	of that there is, 0 to 1. A hand on the ground lies flat on it, its fingers forward
	"""

	def pose(self, said):
		c = {**self.base, **said}
		world, place = super().pose(c)
		into = world['chest'].inverted()
		more = {}
		for side, x, k in (('.r', -1, 'r'), ('.l', 1, 'l')):
			much = c.get(k + 'set', (0,))[0]
			if much <= 0 or k + 'at' not in c:
				continue
			out, forward, high = c[k + 'at']
			reach = into @ (Vector((x * out, -forward, high)) - place['upperarm' + side]) / self.rig.arm
			go = into @ Vector((x * -.15, -.92, -.38))
			thumb = into @ Vector((x * -1, -.15, .10))
			as_said = lambda v: (v.x * x, -v.y, v.z)
			more[k + 'h'] = toward(c[k + 'h'], as_said(reach), much)
			more[k + 'e'] = toward(c.get(k + 'e') or (0, 0, 0), as_said(go), much)
			more[k + 'w'] = toward(c[k + 'w'], as_said(thumb), much)
			more[k + 'free'] = (c[k + 'free'][0] * (1 - much),)
		return super().pose({**c, **more}) if more else (world, place)


def hauled(a, name, long, reach, back, stand, lift, high, yaw, dip, surge, out):
	"""It throws one claw out, sinks it, and drags itself up to it, then the other. `stand`: how much of a turn a claw is in the ground"""
	b = a.base
	speed = (reach - back) / (stand * long)
	turned_ = math.tau / long

	def hand(x):
		x = x % 1.0
		if x < stand:
			k = x / stand
			return (out - .06 * sin(k * math.pi), reach - (reach - back) * k, high)
		k = (x - stand) / (1 - stand)
		e = smooth(k)
		return (out + .16 * sin(k * math.pi), back + (reach - back) * e, high + lift * sin(k * math.pi) ** .8)

	def fn(t):
		x = t / long
		r, l = hand(x), hand(x + .5)
		pull = sin(t * turned_ * 2 + .7)
		side = cos(t * turned_ - .35)
		return dict(rat=r, lat=l, rset=(1,), lset=(1,), hip=add(b['hip'], (.05 * side, .03 * surge * pull, dip * pull - .02)), hipr=add(b['hipr'], (4 * surge * pull, 8 * side, 5 * side)),
			cst=add(b['cst'], (5 * surge * pull, yaw * side, -7 * side)), spn=add(b['spn'], (3 * pull, yaw * .4 * side, 0)), nck=add(b['nck'], (-3 * pull, -yaw * .5 * side, 0)), hed=add(b['hed'], (-5 * surge * pull, -yaw * .8 * side, 5 * side)), jaw=(4 + 3 * pull,))

	return Clip(name, long, fn, True, speed=speed, wind=speed * .7)


def hooked(rig):
	"""Fleshhook: it hangs between its arms"""
	a = Creeper(rig, hip=(0, .05, -.10), hipr=(10, 0, 0), spn=(8, 0, 0), cst=(10, 0, 0), nck=(-6, 0, 0), hed=(-18, 0, 0), rat=(.66, .52, .085), lat=(.70, .40, .085), rset=(1,), lset=(1,), rh=(.55, .45, -.62), lh=(.55, .45, -.62),
		rw=(-1, 0, .2), lw=(-1, 0, .2), rfree=(1,), lfree=(1,), rp=(.95, -.35, .55), lp=(.95, -.35, .55), jaw=(2,), lf=(0, -.1, .2), rf=(0, -.1, .2))
	b = a.base
	LAP = 7.6

	def rest(t):
		breath = sin(t / 3.8 * math.tau)
		late = sin(t / 3.8 * math.tau - .9)
		p = dict(hip=add(b['hip'], (.02 * sin(t / LAP * math.tau), 0, .022 * breath)), cst=add(b['cst'], (-2.5 * breath, 0, 1.5 * sin(t / LAP * math.tau))), hed=add(b['hed'], (2 * late, 7 * sin(t / LAP * math.tau + 1), 0)), jaw=(3 + 2 * late,))
		# (its head goes over on one side, quick as a bird's, and stays there; a claw feels the ground)
		x = (t - 1.0) / 2.2
		e = swell(x, .07, .10)
		if e:
			p['hed'] = add(p['hed'], (4 * e, 16 * e, 38 * e))
			p['nck'] = add(b['nck'], (0, 5 * e, 8 * e))
		y = (t - 3.9) / 2.6
		w = swell(y, .25, .25)
		if w:
			drag = sin(min(max(y, 0), 1) * math.pi * 3) * w
			p['rat'] = add(b['rat'], (-.05 * w, .24 * w - .16 * drag, .05 * max(0, drag) + .02 * w))
			p['cst'] = add(p['cst'], (5 * w, 9 * w, 4 * w))
			p['hed'] = add(p['hed'], (12 * w, -20 * w, -12 * w))
		return p

	idle = Clip('Idle_A', LAP, rest, True)
	walk = hauled(a, 'Walking_A', 1.70, .98, -.02, .62, .30, .085, 15, .030, .8, .60)
	run = hauled(a, 'Running_A', .96, 1.12, -.10, .52, .46, .085, 20, .055, 1.5, .58)
	return a, [idle, walk, run, *hooked_blows(a), hooked_hit(a), hooked_dies(a), boils_up(a), hooked_cries(a)]


def hands_up(b):
	"""(for a blow: both hands said the common way, from where they stand)"""
	return whole(b, 'hip', 'hipr', 'spn', 'cst', 'nck', 'hed', 'rh', 'lh', 'rw', 'lw', 'rfree', 'lfree', 'rset', 'lset', 'rat', 'lat', 'jaw')


def hooked_blows(a):
	b = a.base
	home = hands_up(b)
	# (one claw down from above, with all its weight on the other)
	chop = keys((0, home),
		(.30, dict(hip=add(b['hip'], (.05, -.06, .12)), hipr=(-6, -14, -6), cst=(-14, -34, 10), hed=(4, 30, -6), rset=(0,), rh=(.44, -.10, .84), rfree=(1,), jaw=(14,))),
		(.38, dict(cst=(-17, -38, 11), rh=(.40, -.24, .84))),
		(.50, dict(hip=add(b['hip'], (-.02, .26, -.06)), hipr=(22, 14, 4), spn=(14, 6, 0), cst=(24, 26, -8), hed=(-24, -26, 0), rset=(0,), rh=(.02, .92, -.34), jaw=(20,))),
		(.60, dict(cst=(28, 34, -8), rh=(-.10, .72, -.62), hip=add(b['hip'], (-.02, .24, -.10)))),
		(.76, dict(cst=(27, 34, -8), rh=(-.10, .66, -.62), jaw=(6,))), (1.10, home))
	# (raked across)
	rake = keys((0, home),
		(.28, dict(hip=add(b['hip'], (.04, -.02, .04)), cst=(4, -46, 8), hed=(-8, 44, 0), rset=(0,), rh=(.96, .06, .06), jaw=(10,))),
		(.36, dict(cst=(4, -50, 9), rh=(.96, -.06, .12))),
		(.50, dict(hip=add(b['hip'], (-.04, .22, -.04)), hipr=(14, 16, 0), cst=(16, 36, -6), hed=(-20, -34, 0), rh=(.20, .95, -.10), jaw=(18,))),
		(.60, dict(cst=(16, 50, -8), rh=(-.55, .66, -.16))),
		(.74, dict(cst=(15, 48, -8), rh=(-.56, .60, -.18), jaw=(5,))), (1.05, home))
	# (both together, reared up on its smoke)
	both = keys((0, home),
		(.40, dict(hip=add(b['hip'], (0, -.10, .34)), hipr=(-14, 0, 0), spn=(-6, 0, 0), cst=(-26, 0, 0), hed=(20, 0, 0), rset=(0,), lset=(0,), rh=(.52, -.02, .82), lh=(.52, -.02, .82), jaw=(26,))),
		(.52, dict(cst=(-30, 0, 0), rh=(.50, -.16, .82), lh=(.50, -.16, .82))),
		(.66, dict(hip=add(b['hip'], (0, .30, -.12)), hipr=(26, 0, 0), spn=(16, 0, 0), cst=(30, 0, 0), hed=(-34, 0, 0), rh=(.12, .86, -.46), lh=(.12, .86, -.46), jaw=(12,))),
		(.90, dict(cst=(33, 0, 0), rh=(.10, .74, -.62), lh=(.10, .74, -.62))), (1.30, home))
	# (the hook thrown out, sunk in, and hauled home hand over hand)
	drag = keys((0, home),
		(.32, dict(cst=(-6, -44, 6), hed=(0, 40, 0), hip=add(b['hip'], (0, -.10, .08)), rset=(0,), rh=(.60, -.50, .50), jaw=(8,))),
		(.50, dict(hip=add(b['hip'], (0, .34, -.02)), hipr=(24, 14, 0), cst=(14, 34, 0), hed=(-26, -30, 0), rh=(.02, 1.0, .0), jaw=(24,))),
		(.66, dict(rh=(.02, 1.0, -.06))),
		(1.05, dict(hip=add(b['hip'], (0, -.16, .02)), hipr=(-4, -10, 0), cst=(-4, -30, 4), hed=(-6, 26, 0), rh=(.42, .10, -.40), jaw=(16,))),
		(1.20, dict(cst=(-6, -36, 4), rh=(.50, -.10, -.36))), (1.60, home))
	return [Clip('Melee_1H_Attack_Chop', 1.10, chop, hit=.52), Clip('Melee_1H_Attack_Slice_Diagonal', 1.05, rake, hit=.50), Clip('Melee_Dualwield_Attack_Chop', 1.30, both, hit=.68), Clip('Drag', 1.60, drag, hit=.52)]


def hooked_hit(a):
	b = a.base
	home = hands_up(b)
	return Clip('Hit_A', .50, keys((0, home), (.08, dict(hip=add(b['hip'], (.03, -.12, .06)), hipr=(-6, 8, 0), cst=(-14, 16, 8), hed=(-30, 22, 20), jaw=(24,), lset=(.0,), lh=(.70, .40, .10))),
		(.24, dict(hip=add(b['hip'], (.02, -.08, -.03)), cst=(6, 10, 4), hed=(-8, 14, 10), jaw=(8,), lset=(1,))), (.50, home)))


def hooked_dies(a):
	"""What holds it together goes: it claws at the air, falls on its face, and the smoke runs out of it"""
	b = a.base
	rig = a.rig
	low = (.20 - rig['hips'].z) / rig.leg
	return Clip('Death_A', 2.3, keys((0, hands_up(b)),
		(.22, dict(hip=add(b['hip'], (0, -.14, .20)), hipr=(-18, 10, 0), cst=(-30, 14, 6), hed=(-26, 0, 16), rset=(0,), lset=(0,), rh=(.62, .20, .72), lh=(.72, .30, .50), jaw=(32,))),
		(.55, dict(hip=add(b['hip'], (.04, -.06, .06)), cst=(-22, -12, -6), hed=(-20, -16, -10), rh=(.40, .55, .50), lh=(.66, .10, .62))),
		(.95, dict(hip=(.04, .10, low * .75), hipr=(48, -10, 0), spn=(12, 0, 0), cst=(14, 0, 0), hed=(-10, 20, 0), rh=(.58, .66, .10), lh=(.72, .40, .10), jaw=(16,))),
		(1.12, dict(hip=(.05, .18, low), hipr=(74, -12, 4), spn=(10, 0, 0), cst=(8, 0, 0), hed=(4, 34, 10), rh=(.66, .28, .66), lh=(.80, .16, .20))),
		(1.22, dict(hip=(.05, .18, low + .05))), (1.36, dict(hip=(.05, .18, low))),
		(1.75, dict(rh=(.60, .24, .52), jaw=(20,))), (2.3, dict(rh=(.62, .24, .52), hed=(6, 40, 10), jaw=(12,)))))


def boils_up(a):
	"""Out of the ground as smoke comes: all at once, claws last"""
	b = a.base
	under = -a.rig['head'].z * 1.15 / a.rig.leg
	home = hands_up(b)
	return Clip('Rise', 1.7, keys((0, {**home, 'hip': (0, 0, under), 'cst': (30, 0, 0), 'hed': (20, 0, 0)}), (.55, dict(hip=(0, 0, under * .62), cst=(34, 0, 0))), (1.05, dict(hip=(0, .04, .16), cst=(-20, 0, 0), hed=(-20, 0, 0), jaw=(26,))), (1.7, home)))


def hooked_cries(a):
	b = a.base
	home = hands_up(b)
	up = dict(hip=add(b['hip'], (0, -.04, .26)), hipr=(-8, 0, 0), cst=(-24, 0, 0), hed=(-22, 0, 0), rset=(0,), lset=(0,), rh=(.88, .10, .40), lh=(.88, .10, .40), jaw=(30,))
	return Clip('Cheer', 1.8, keys((0, home), (.35, up), (.7, {**up, 'hed': (-24, 14, 8)}), (1.05, {**up, 'hed': (-24, -14, -8), 'jaw': (34,)}), (1.8, home)))


# ------------------------------------------------------------ those who go on two legs
def biped(rig, long=4.0, deep=1.0, life=None, walk=(1.25, .9, .60, .12), run=(.78, 1.35, .46, .20), lean=(4, 14), sway=(6, 8), more=None, **base):
	"""
	Its idle, walk and run. `life(t)`: what it does while nothing is asked of it: added to its breathing, over `long` seconds. `walk`, `run`: (a lap, how far a
	foot goes, how much of the lap it is down, how high it lifts). `more(x, run)` what else goes with a step, x the turn of the lap
	"""
	a = Actor(rig, **base)
	b = a.base
	breaths = max(1, round(long / 3.4))

	def rest(t):
		turn_ = t / long * math.tau * breaths
		s, late = sin(turn_), sin(turn_ - .8)
		p = dict(hip=add(b['hip'], (.010 * sin(t / long * math.tau), 0, -.006 * deep * (1 - cos(turn_)))), cst=add(b['cst'], (-1.9 * deep * s, 0, .8 * late)), nck=add(b['nck'], (.8 * deep * s, 0, 0)), hed=add(b['hed'], (1.0 * late, 3 * sin(t / long * math.tau), 0)),
			rh=add(b['rh'], (.006 * s, .006 * late, .012 * deep * s)), lh=add(b['lh'], (.010 * s, .010 * late, .012 * deep * late)))
		return joined(p, b, life(t)) if life else p

	def going(name, how, lean_, sway_, fast):
		lap, reach, stand, lift = how
		step, speed = gait(a, lap, reach, stand, lift, bounce=.022 + .02 * fast, crouch=.05, lean=lean_, sway=sway_, twist=5, arms=.10 + .08 * fast, heel=30, roll=3)

		def fn(t):
			p = step(t)
			return joined(p, b, more(t / lap * math.tau, fast)) if more else p

		return Clip(name, lap, fn, True, speed=speed, wind=speed * .7)

	return a, [Clip('Idle_A', long, rest, True), going('Walking_A', walk, lean[0], sway[0], 0), going('Running_A', run, lean[1], sway[1], 1)]


def joined(p, b, said):
	"""A pose with more turned and moved in it (`said`, of any joints)"""
	return {**p, **{name: add(p.get(name, b.get(name, (0,) * len(v))), v) for name, v in said.items()}}


def moment(t, start, long, a=.25, b=.25):
	"""(how much of something there is that begins at `start` and takes `long`)"""
	return swell((t - start) / long, a, b)


FOR_BLOWS = ('hip', 'hipr', 'spn', 'cst', 'nck', 'hed', 'jaw', 'rh', 'lh', 'rw', 'lw', 'rp', 'lp', 'rfree', 'lfree', 'lf', 'rf', 'lfr', 'rfr')


def blow(a, name, long, hit, *moments, more=()):
	"""A clip from where it stands and back: `moments` of (second, what is said there, over its stance: a triple is added to it if it starts with '+')"""
	b = a.base
	names = [n for n in FOR_BLOWS + tuple(more) if n in b]
	home = {n: b[n] for n in names}
	said = []
	for second, pose in moments:
		full = {}
		for joint, value in pose.items():
			full[joint] = add(b.get(joint, (0, 0, 0)), value[1:]) if value[0] == '+' else value
		said.append((second, full))
	return Clip(name, long, keys((0, home), *said, (long, home)), hit=hit)


def two_handed_chop(a, name='Melee_2H_Attack_Chop', long=1.45, hit=.62, more=()):
	"""Over the head and down, all of him behind it"""
	k = hit / .62
	return blow(a, name, long, hit,
		(.36 * k, dict(hip=('+', 0, -.10, .03), hipr=('+', -6, -10, 0), spn=('+', -6, 0, 0), cst=('+', -20, -12, 0), hed=('+', 12, 14, 0), rh=(.30, .12, .80), rw=(.05, -.62, .78), rfree=(0,), lh=(.40, .30, .55))),
		(.50 * k, dict(cst=('+', -24, -13, 0), rh=(.30, .02, .84), rw=(.05, -.80, .58), lf=('+', 0, .12, .10))),
		(.62 * k, dict(hip=('+', 0, .22, -.16), hipr=('+', 16, 8, 0), spn=('+', 12, 4, 0), cst=('+', 26, 10, 0), hed=('+', -26, -10, 0), rh=(.06, .88, -.24), rw=(0, .95, .10), lh=(.30, .60, -.40), lf=('+', 0, .30, 0), rf=('+', 0, -.10, 0), rfr=(30, 18, 0))),
		(.72 * k, dict(hip=('+', 0, .23, -.20), cst=('+', 30, 10, 0), rh=(.04, .82, -.44), rw=(0, .96, -.14))),
		(1.0 * k, dict(cst=('+', 28, 10, 0), lf=('+', 0, .30, 0), rf=('+', 0, -.10, 0))),
		(long - .22, dict(lf=('+', 0, .12, .05), rfr=(8, 14, 0))), more=more)


def wide_slice(a, name='Melee_2H_Attack_Slice', long=1.35, hit=.52, more=()):
	"""Round from the one side to the other"""
	k = hit / .52
	return blow(a, name, long, hit,
		(.32 * k, dict(hip=('+', -.03, -.06, -.02), hipr=('+', 0, -24, 0), spn=('+', 0, -8, 0), cst=('+', 0, -30, -4), hed=('+', 0, 44, 0), rh=(.82, -.20, -.10), rw=(.62, -.70, .10), rfree=(0,), lh=(.10, .50, -.40))),
		(.42 * k, dict(cst=('+', 0, -34, -5), rh=(.82, -.28, -.04), lf=('+', 0, .10, .07))),
		(.52 * k, dict(hip=('+', .02, .18, -.10), hipr=('+', 8, 14, 0), spn=('+', 4, 8, 0), cst=('+', 10, 22, 5), hed=('+', -8, -30, 0), rh=(.16, .92, -.12), rw=(-.10, .98, .06), lh=(.50, .0, -.60), lf=('+', 0, .24, 0), rf=('+', 0, -.10, 0), rfr=(24, 16, 0))),
		(.64 * k, dict(cst=('+', 10, 36, 7), rh=(-.42, .68, .02), rw=(-.86, .42, .14))),
		(.90 * k, dict(cst=('+', 9, 34, 7), rh=(-.42, .64, .02), lf=('+', 0, .24, 0), rf=('+', 0, -.10, 0))),
		(long - .20, dict(lf=('+', 0, .10, .05), rfr=(6, 14, 0))), more=more)


def struck_back(a, long=.55, side=1, much=1.0, more=(), extra={}):
	"""What a blow does to it: thrown the way the blow went, and it finds its feet"""
	return blow(a, 'Hit_A', long, None,
		(.08, {**dict(hip=('+', .02 * side, -.09 * much, -.03), cst=('+', -13 * much, 13 * side * much, 6 * side), hed=('+', -16 * much, 20 * side * much, 12 * side), jaw=(18,), lh=('+', .14, .10, .24), rh=('+', .08, .06, .10)), **extra}),
		(.24, dict(hip=('+', .01 * side, -.05 * much, -.07), cst=('+', 7 * much, 8 * side, 2), hed=('+', 6, 10 * side, 4), jaw=(4,))), more=more)


def goes_down(a, long=2.0, face=True, side=12, lies=.17, more={}, first={}):
	"""It dies: struck upright, on its knees, and over; `face` forward or on its back. `lies`: how high its hips are as it lies"""
	b = a.base
	rig = a.rig
	down = (lies - rig['hips'].z) / rig.leg
	names = {n: b[n] for n in FOR_BLOWS if n in b}
	hit = dict(hip=add(b['hip'], (0, -.12, -.02)), hipr=(-6, 6, 0), cst=(-24, 10, 5), hed=(-20, -10, 0), rh=(.62, .24, .20), lh=(.60, .34, .26), rfree=(.8,), lfree=(1,), jaw=(24,), **first)
	if face:
		knees = dict(hip=(.02, .02, down * .52), hipr=(14, -4, 0), spn=(10, 0, 0), cst=(14, 0, 0), hed=(14, 8, 0), rh=(.52, .40, -.60), lh=(.56, .44, -.56), lf=(.05, -.10, .02), rf=(.06, -.36, .02), rfr=(54, 14, 0), lfr=(46, 14, 0), jaw=(10,))
		flat = dict(hip=(.03, .20, down), hipr=(84, -side, 6), spn=(2, 0, 0), cst=(2, 0, 2), hed=(-6, 40, 0), rh=(.80, .14, .34), lh=(.78, .04, -.16), lf=(.12, -.44, .02), rf=(.12, -.62, 0), lfr=(80, 20, 0), rfr=(84, 20, 0))
	else:
		knees = dict(hip=(.0, -.30, down * .50), hipr=(-34, 4, 0), spn=(-6, 0, 0), cst=(-4, 0, 0), hed=(24, 0, 0), rh=(.80, .30, .10), lh=(.80, .36, .0), lf=(.08, .28, .10), rf=(.10, .16, .04), lfr=(-14, 16, 0), rfr=(-10, 18, 0), jaw=(16,))
		flat = dict(hip=(.0, -.42, down), hipr=(-84, side, 4), spn=(0, 0, 0), cst=(2, 0, 4), hed=(-8, 38, 0), rh=(.86, .06, .14), lh=(.80, .10, -.26), lf=(.10, .46, .0), rf=(.16, .30, .06), lfr=(-60, 26, 0), rfr=(-50, 30, 0))
	near = {**flat, 'hip': add(flat['hip'], (0, 0, .05))}
	return Clip('Death_A', long, keys((0, names), (.14, hit), (long * .34, knees), (long * .56, {**flat, **more}), (long * .61, near), (long * .67, flat), (long, dict(hed=add(flat['hed'], (2, 8, 0)), jaw=(14,)))))


def cries(a, long=1.6, more={}):
	"""All of it opened, and a cry"""
	up = {**dict(hip=('+', 0, -.03, .01), spn=('+', -6, 0, 0), cst=('+', -18, 0, 0), hed=('+', -18, 0, 0), rh=(.80, .20, .26), lh=(.80, .20, .30), jaw=(28,)), **more}
	return blow(a, 'Cheer', long, None, (.32, up), (.60, {**up, 'hed': ('+', -20, 12, 6)}), (.95, {**up, 'hed': ('+', -20, -12, -6)}), more=tuple(more))


# ------------------------------------------------------------ those who drift
def drifting(rig, long=6.0, life=None, high=.03, lean=(8, 20), more=None, trail=None, **base):
	"""It hangs in the air on its smoke. `more(x, k)`: what else goes on all the time (k 0 at rest, 1 walking, 2 running), `trail`: how its arms go as it does"""
	a = Creeper(rig, **{**dict(lf=(0, -.1, .2), rf=(0, -.1, .2), rfree=(1,), lfree=(1,)), **base})
	b = a.base

	def rest(t):
		x = t / long * math.tau
		p = dict(hip=add(b['hip'], (.03 * sin(x), .02 * sin(2 * x + 1), high * sin(2 * x))), hipr=add(b['hipr'], (1.5 * sin(2 * x - .6), 0, 1.5 * sin(x))), cst=add(b['cst'], (-2 * sin(2 * x - .9), 0, 1.5 * sin(x + .5))), hed=add(b['hed'], (2 * sin(2 * x - 1.4), 4 * sin(x), 0)),
			rh=add(b['rh'], (.02 * sin(2 * x), .02 * sin(x), .025 * sin(2 * x - 1.0))), lh=add(b['lh'], (.02 * sin(2 * x + .5), .02 * sin(x + 1), .025 * sin(2 * x - 1.6))))
		p = joined(p, b, more(x * round(long / 1.5), 0)) if more else p
		return joined(p, b, life(t)) if life else p

	def going(name, lap, k):
		def fn(t):
			x = t / lap * math.tau
			p = dict(hip=add(b['hip'], (.02 * sin(x), .02, .5 * high + high * sin(2 * x))), hipr=add(b['hipr'], (lean[k - 1], 0, 3 * sin(x))), spn=add(b['spn'], (lean[k - 1] * .3, 0, 0)), hed=add(b['hed'], (-lean[k - 1] * 1.1, 3 * sin(x), 0)),
				rh=add(b['rh'], (0, -.10 * k + .02 * sin(x), .03 * sin(2 * x))), lh=add(b['lh'], (0, -.10 * k + .02 * sin(x + 1), .03 * sin(2 * x - 1))))
			if trail:
				p.update({n: toward(p[n], v, k / 2) for n, v in trail.items()})
			return joined(p, b, more(x * round(lap / (1.2 / k)), k)) if more else p
		return Clip(name, lap, fn, True, wind=1.6 * k)

	return a, [Clip('Idle_A', long, rest, True), going('Walking_A', 2.4, 1), going('Running_A', 1.2 if not more else 1.8, 2)]


def sinks_away(a, long=2.2, lies=.16, more={}, last={}):
	"""What holds it up goes out of it: it hangs, crumples, and lies on its face in its own smoke"""
	b = a.base
	down = (lies - a.rig['hips'].z) / a.rig.leg
	names = {n: b[n] for n in FOR_BLOWS + tuple(more) if n in b}
	return Clip('Death_A', long, keys((0, names),
		(.16, dict(hip=add(b['hip'], (0, -.14, .16)), hipr=(-14, 8, 4), cst=(-26, 10, 6), hed=(-30, -12, 0), rh=(.70, .20, .60), lh=(.72, .24, .46), jaw=(30,), **more)),
		(long * .34, dict(hip=add(b['hip'], (.02, -.06, down * .20)), cst=(-10, -8, -4), hed=(-10, 16, 10), rh=(.50, .40, .30), lh=(.56, .30, .10), jaw=(20,))),
		(long * .56, {**dict(hip=(.03, .16, down), hipr=(76, -12, 6), spn=(6, 0, 0), cst=(8, 0, 0), hed=(-4, 34, 10), rh=(.80, .30, .40), lh=(.86, .10, -.10)), **last}),
		(long * .62, dict(hip=(.03, .16, down + .05))), (long * .68, dict(hip=(.03, .16, down))), (long, dict(hed=(0, 42, 12), jaw=(12,)))))


# ------------------------------------------------------------ each one's own
def digger(rig):
	"""Marrowhand: always about to be struck. It listens, it looks behind it, it settles what it carries"""
	def life(t):
		look = moment(t, .8, 2.2, .10, .12)
		heave = moment(t, 4.6, 1.7, .25, .35)
		up = math.exp(-(((t - 5.35) / .14) ** 2))
		return dict(hed=(-8 * look + 6 * heave, 46 * look * cos((t - .8) * 2.0), -10 * look), cst=(-3 * look + 9 * heave - 12 * up, 10 * look, 0), hip=(0, 0, -.05 * heave + .06 * up), creel=(-4 * heave + 10 * up, 0, 3 * sin(t * 9) * heave))

	a, clips = biped(rig, 7.4, 1.0, life, walk=(1.05, .74, .60, .11), run=(.66, 1.0, .48, .17), lean=(6, 16), sway=(9, 10), more=lambda x, k: dict(creel=(3 * sin(2 * x) * (1 + k), 0, 4 * sin(x) * (1 + k)), hed=(0, 6 * sin(x), 0)),
		hip=(0, .02, -.10), hipr=(10, -8, 0), spn=(8, 0, 0), cst=(8, 4, 0), nck=(-8, 0, 0), hed=(-22, 6, 0), rh=(.34, .36, -.76), lh=(.24, .62, -.46), rfree=(1,), lfree=(1,), rp=(.8, -.6, .1), lp=(.8, -.5, -.2), lf=(.02, .12, 0), rf=(.04, -.14, 0), lfr=(0, 12, 0), rfr=(0, 22, 0), lk=(.3,), rk=(.3,))
	b = a.base
	chop = blow(a, 'Melee_1H_Attack_Chop', 1.05, .46,
		(.28, dict(hip=('+', 0, -.08, .03), cst=('+', -16, -26, 4), hed=('+', 6, 22, 0), rh=(.44, -.06, .82))),
		(.36, dict(cst=('+', -19, -30, 5), rh=(.42, -.20, .82))),
		(.46, dict(hip=('+', 0, .20, -.10), cst=('+', 20, 18, -4), hed=('+', -20, -16, 0), rh=(.06, .90, -.30), lf=('+', 0, .18, 0))),
		(.62, dict(cst=('+', 24, 22, -4), rh=(-.02, .72, -.60), lf=('+', 0, .18, 0))))

	def dig(t):
		# (in with the spade, levered, and what was there is thrown over its shoulder)
		x = t / 1.5
		drive = smooth(x / .26) * (1 - smooth((x - .40) / .22))
		throw = swell((x - .42) / .5, .4, .5)
		return dict(hip=add(b['hip'], (0, .04 * drive, -.12 * drive - .02)), hipr=add(b['hipr'], (10 * drive, -8 * throw, 0)), spn=add(b['spn'], (12 * drive - 4 * throw, 0, 0)), cst=add(b['cst'], (22 * drive - 14 * throw, 12 * drive - 26 * throw, 0)), hed=add(b['hed'], (-10 * drive + 6 * throw, -8 * drive + 24 * throw, 0)),
			rh=toward(toward((.22, .74, -.30), (.10, .60, -.78), drive), (.42, .20, .62), throw), lh=toward((.18, .66, -.40), (.10, .58, -.70), drive), creel=(6 * math.exp(-(((x - .80) / .06) ** 2)), 0, 0), lf=add(b['lf'], (.02, .10, 0)), rf=add(b['rf'], (.03, -.04, 0)))

	return a, clips + [chop, Clip('Dig', 1.5, dig, True, marks=[('hit', .40)]), struck_back(a, .60, -1, 1.2), goes_down(a, 1.9, True, 14, lies=.14), rises(a, 2.4), cries(a, 1.5, dict(rh=(.50, .10, .84), lh=(.60, .30, .30)))]


def spitter(rig):
	"""Spitejaw: a wading bird's patience, a snake's neck"""
	shut = {'side.l': (0, -4, 0), 'side.r': (0, 4, 0)}

	def gape(k):
		return {'jaw': (4 + 30 * k,), 'side.l': (-16 * k, 34 * k, 0), 'side.r': (-16 * k, -34 * k, 0)}

	def life(t):
		preen = moment(t, 1.0, 2.0, .20, .20)
		yawn = moment(t, 4.8, 1.8, .35, .30)
		quick = sin(t * 26) * preen
		out = dict(nck=(18 * preen - 16 * yawn, 34 * preen, 0), hed=(34 * preen + 3 * quick - 10 * yawn, 26 * preen, 16 * preen), sac=(0, 0, 0))
		for name, value in gape(yawn * .9).items():
			out[name] = value if name != 'jaw' else (26 * yawn,)
		return out

	def more(x, k):
		return dict(nck=(5 * sin(2 * x), -4 * sin(x), 0), hed=(-5 * sin(2 * x - .3), 3 * sin(x), 0), tailroot=(4 * sin(2 * x), 12 * sin(x), 0))

	a, clips = biped(rig, 7.8, .8, life, walk=(1.15, 1.0, .62, .17), run=(.62, 1.5, .46, .26), lean=(2, 8), sway=(5, 5), more=more,
		hip=(0, 0, -.06), hipr=(-2, 0, 0), cst=(0, 0, 0), nck=(0, 0, 0), hed=(6, 0, 0), jaw=(4,), rh=(.18, .72, -.10), lh=(.18, .72, -.10), rfree=(1,), lfree=(1,), rp=(.6, -.7, -.6), lp=(.6, -.7, -.6), lf=(.02, .10, 0), rf=(.02, -.10, 0), lfr=(0, 8, 0), rfr=(0, 12, 0), sac=(0, 0, 0), tailroot=(0, 0, 0), **shut)
	more_ = ('sac', 'side.l', 'side.r', 'tailroot')
	spit = blow(a, 'Ranged_1H_Shoot', 1.25, .56,
		(.36, dict(hip=('+', 0, -.10, -.04), hipr=('+', -8, 0, 0), nck=(-36, 0, 0), hed=(34, 0, 0), jaw=(6,), tailroot=(-14, 0, 0))),
		(.48, dict(nck=(-42, 0, 0), hed=(38, 0, 0), jaw=(10,))),
		(.56, dict(hip=('+', 0, .16, -.05), hipr=('+', 8, 0, 0), nck=(40, 0, 0), hed=(-34, 0, 0), tailroot=(14, 0, 0), **gape(1.0))),
		(.68, dict(nck=(46, 0, 0), hed=(-34, 0, 0), **gape(1.05))),
		(.86, dict(nck=(20, 0, 0), hed=(-6, 0, 0), **gape(.4))), more=more_)
	beats = round(1.25 * 30)
	spit.sizes = {'sac': [1 + .85 * swell(i / beats / .46, .75, .16) if i / beats < .46 else 1 for i in range(beats + 1)]}
	bite = blow(a, 'Bite', .95, .40,
		(.24, dict(hip=('+', 0, -.06, 0), nck=(-24, 0, 0), hed=(14, 0, 0), **gape(.9))),
		(.34, dict(hip=('+', 0, .16, -.06), nck=(40, 0, 0), hed=(-24, 0, 0), **gape(1.0))),
		(.40, dict(hip=('+', 0, .20, -.08), nck=(50, 0, 0), hed=(-20, 0, 0), jaw=(2,), **shut)),
		(.58, dict(nck=(34, 0, 0), hed=(-10, 26, 24))), more=more_)
	return a, clips + [spit, bite, struck_back(a, .5, 1, 1.0, more_, dict(nck=(-30, 26, 10), **gape(.6))), goes_down(a, 2.1, True, 16, lies=.17, more=dict(nck=(30, 20, 0)), first=dict(nck=(-34, 0, 0))), rises(a, 2.4), cries(a, 1.6, dict(nck=(-26, 0, 0), **gape(1.0)))]


def liar(rig):
	"""Liarmouth: it never stops moving its hands; the fan behind it opens and shuts as if it breathed"""
	def fan(k, x=0.0):
		"""(k: 0 as it is modelled, 1 spread and bent forward, -1 folded)"""
		out = {}
		for number in range(3):
			late = sin(x - number * .9)
			for s, side in (('.l', 1), ('.r', -1)):
				out['fan%d%s' % (number + 1, s)] = (10 * k + 2.5 * late, 0, side * (12 * k + 3 * late + 5 * number * k))
				out['fantip%d%s' % (number + 1, s)] = (26 * k + 5 * sin(x - number * .9 - .8), 0, side * 5 * late)
		return out

	def life(t):
		lean_in = moment(t, 1.0, 2.6, .25, .20)
		laugh = moment(t, 5.0, 1.4, .15, .30)
		shake = sin(t * 28) * laugh
		return dict(hed=(8 * lean_in - 14 * laugh + 3 * shake, -22 * lean_in, 26 * lean_in), cst=(10 * lean_in - 6 * laugh + 1.6 * shake, -10 * lean_in, 0), rh=(-.16 * lean_in, .30 * lean_in, .52 * lean_in), lh=(-.05 * lean_in, .10 * lean_in, .10 * lean_in), jaw=(12 * laugh + 5 * lean_in * (1 + sin(t * 17)),), hip=(0, 0, .03 * shake), **fan(.5 * lean_in - .3 * laugh))

	a, clips = drifting(rig, 7.8, life, .030, (9, 18), lambda x, k: fan(-.25 * k, x), dict(rh=(.42, -.10, -.78), lh=(.42, -.10, -.78)),
		hip=(0, 0, 0), hipr=(2, 0, 0), spn=(2, 0, 0), cst=(2, 0, 0), hed=(-2, 0, 0), rh=(.50, .56, -.44), lh=(.56, .50, -.30), rp=(.9, -.4, -.3), lp=(.9, -.4, -.3), jaw=(1,), **fan(0))
	names = tuple(fan(0))
	shoot = blow(a, 'Ranged_Magic_Shoot', 1.20, .52,
		(.34, dict(hip=('+', 0, -.10, .02), cst=('+', -10, 0, 0), hed=('+', 6, 0, 0), rh=(.30, .24, .10), lh=(.30, .24, .10), jaw=(4,), **fan(-.8))),
		(.52, dict(hip=('+', 0, .16, 0), cst=('+', 16, 0, 0), hed=('+', -14, 0, 0), rh=(.24, .92, -.06), lh=(.24, .92, -.06), jaw=(18,), **fan(1.0))),
		(.72, dict(rh=(.28, .90, -.08), lh=(.28, .90, -.08), jaw=(12,), **fan(.9))), more=names)
	whisper = blow(a, 'Whisper', 1.90, .90,
		(.50, dict(hip=('+', 0, .10, -.03), cst=('+', 12, 14, 0), hed=('+', 4, -16, 20), rh=(-.06, .62, .28), lh=(.30, .80, -.16), jaw=(5,), **fan(.5))),
		(.90, dict(hip=('+', 0, .16, -.03), cst=('+', 15, 16, 0), hed=('+', 6, -18, 24), rh=(-.02, .70, .30), lh=(.10, .94, -.06), jaw=(12,), **fan(1.0))),
		(1.10, dict(jaw=(3,))), (1.28, dict(jaw=(13,), lh=(.06, .92, .0))), (1.46, dict(jaw=(4,), **fan(.7))), more=names)
	command = blow(a, 'Command', 2.0, .90,
		(.45, dict(hip=('+', 0, 0, -.10), cst=('+', 18, 0, 0), hed=('+', 14, 0, 0), rh=(.20, .50, -.60), lh=(.20, .50, -.60), **fan(-1.0))),
		(.90, dict(hip=('+', 0, 0, .14), cst=('+', -18, 0, 0), hed=('+', -18, 0, 0), rh=(.84, .20, .44), lh=(.84, .20, .44), jaw=(26,), **fan(1.1))),
		(1.45, dict(rh=(.86, .16, .50), lh=(.86, .16, .50), jaw=(24,), **fan(1.2))), more=names)
	return a, clips + [shoot, whisper, command, struck_back(a, .55, -1, 1.0, names, fan(-.9)), sinks_away(a, 2.2, .14, fan(.8), fan(-1.0)), boils_up(a), cries(a, 1.8, fan(1.1))]


def choir(rig):
	"""Painchoir: they breathe in turn, and pull each other this way and that"""
	def others(x, much=1.0, back=0.0):
		out = {}
		for number in range(3):
			s, late = sin(x - number * 2.1), sin(x - number * 2.1 - .7)
			out['choir%d' % (number + 1)] = (3 * much * s - 6 * back, 3 * much * late, 3.5 * much * late)
			out['choirhead%d' % (number + 1)] = (5 * much * late - 20 * back, 8 * much * s, 9 * much * late)
		return out

	def life(t):
		pull = moment(t, 1.2, 1.8, .12, .30)
		sob = moment(t, 5.2, 2.0, .20, .30)
		shake = sin(t * 24) * sob
		return dict(cst=(4 * pull + 10 * sob + 1.5 * shake, 0, -12 * pull), hed=(16 * sob + 3 * shake, 24 * pull, 14 * pull), choir1=(0, 0, -11 * pull), choirhead1=(12 * sob, 0, -16 * pull), choir3=(8 * sob + shake, 0, 0), rh=(-.20 * sob, .20 * sob, .40 * sob), lh=(-.20 * sob, .20 * sob, .40 * sob))

	a, clips = drifting(rig, 8.4, life, .022, (5, 11), lambda x, k: others(x, 1 + .6 * k), None,
		hip=(0, 0, 0), hed=(-4, 0, 0), rh=(.66, .34, .16), lh=(.72, .30, .06), rp=(.9, -.3, -.6), lp=(.9, -.3, -.6), **others(0, 0))
	b = a.base
	names = tuple(others(0, 0))
	shoot = blow(a, 'Ranged_Magic_Shoot', 1.35, .60,
		(.38, dict(hip=('+', 0, -.06, -.03), cst=('+', 12, 0, 0), hed=('+', 18, 0, 0), rh=(.20, .44, -.20), lh=(.20, .44, -.20), **others(0, 0, -1.2))),
		(.60, dict(hip=('+', 0, .08, .05), cst=('+', -12, 0, 0), hed=('+', -16, 0, 0), rh=(.62, .70, .28), lh=(.62, .70, .28), **others(0, 0, 1.0))),
		(.86, dict(rh=(.66, .64, .32), lh=(.66, .64, .32), **others(1.0, 1.0, .9))), more=names)
	lap = 3.2

	def sing(t):
		x = t / lap * math.tau
		s = sin(x)
		tremble = sin(t * 40) * .9
		p = dict(hip=add(b['hip'], (.03 * s, 0, .07 + .02 * sin(2 * x))), cst=add(b['cst'], (-14 + 2 * s, 5 * s, 4 * s)), hed=add(b['hed'], (-18 + tremble, 9 * s, 6 * s)), rh=(.80, .24, .40 + .05 * s), lh=(.80, .24, .44 - .05 * s))
		return joined(p, b, others(x, 1.6, 1.0 + .15 * sin(2 * x)))

	scream = blow(a, 'Scream', 1.70, .70,
		(.46, dict(hip=('+', 0, 0, -.09), cst=('+', 24, 0, 0), hed=('+', 26, 0, 0), rh=(.10, .40, .10), lh=(.10, .40, .10), **others(0, 0, -1.8))),
		(.70, dict(hip=('+', 0, 0, .15), cst=('+', -22, 0, 0), hed=('+', -24, 0, 0), rh=(.88, .10, .44), lh=(.88, .10, .44), **others(0, 0, 1.6))),
		(1.20, dict(rh=(.90, .06, .48), lh=(.90, .06, .48), **others(1.5, 1.6, 1.6))), more=names)
	return a, clips + [shoot, Clip('Sing', lap, sing, True), scream, struck_back(a, .60, 1, .9, names, others(1.0, 3.0, .6)), sinks_away(a, 2.4, .26, others(.5, 3.0, 1.4), others(2.0, 2.0, -3.0)), boils_up(a), cries(a, 1.8, others(0, 1, 1.4))]


def flayer(rig):
	"""Skinwing: heavy on the wing, folding to nothing between two beats"""
	def beat(x, much):
		"""(down with the whole of it, up with it folded)"""
		s, late, tip = sin(x), sin(x - .9), sin(x - 1.7)
		out = {}
		for side, k in (('.l', 1), ('.r', -1)):
			out['wing' + side] = (4 * much * late, 0, -k * (22 * much * s + 2))
			out['wingmid' + side] = (0, -k * 7 * much * late, -k * (18 * much * late - 5 * much))
			out['wingtip' + side] = (0, -k * 10 * much * tip, -k * 16 * much * tip)
		return out

	def fly(name, lap, much, lean, reach):
		def fn(t):
			x = t / lap * math.tau
			p = dict(hip=add(b['hip'], (0, .02 * cos(x), -.055 * much * sin(x - .5))), hipr=add(b['hipr'], (lean, 0, 0)), nck=add(b['nck'], (-lean * .5, 0, 0)), hed=add(b['hed'], (-lean * .5 + 3 * sin(x - 1), 0, 0)), rh=toward(b['rh'], (.34, -.40, -.60), reach), lh=toward(b['lh'], (.34, -.40, -.60), reach))
			return joined(p, b, beat(x, much))
		return Clip(name, lap, fn, True, wind=2.2 * reach)

	a = Creeper(rig, hip=(0, 0, 0), hipr=(-14, 0, 0), spn=(0, 0, 0), cst=(-4, 0, 0), hed=(10, 0, 0), rh=(.42, .40, -.70), lh=(.42, .40, -.70), rfree=(1,), lfree=(1,), lf=(0, -.1, .2), rf=(0, -.1, .2), jaw=(2,), **beat(0, 0))
	b = a.base

	def rest(t):
		# (six beats to a lap; in one stretch it hangs on spread wings and looks about, in another it snaps at the air)
		hang = moment(t, 1.4, 2.3, .20, .20)
		snap = moment(t, 5.2, 1.2, .20, .30)
		x = t / 1.5 * math.tau
		p = dict(hip=add(b['hip'], (.06 * sin(t / 7.5 * math.tau), 0, -.05 * (1 - hang) * sin(x - .5) - .04 * hang)), hipr=add(b['hipr'], (10 * hang, 0, 6 * sin(t / 7.5 * math.tau))), hed=add(b['hed'], (14 * hang - 20 * snap, 40 * hang * sin((t - 1.4) * 2.7), 0)), jaw=(2 + 28 * snap * abs(sin(t * 14)),), nck=(16 * snap, 24 * snap, 0),
			rh=add(b['rh'], (0, .03 * sin(x), .03 * sin(x - 1))), lh=add(b['lh'], (0, .03 * sin(x + .5), .03 * sin(x - 1.5))))
		return joined(p, b, beat(x, 1 - .85 * hang))

	names = tuple(beat(0, 0))
	high = {'wing.l': (0, 0, 34), 'wing.r': (0, 0, -34), 'wingmid.l': (0, 0, 20), 'wingmid.r': (0, 0, -20), 'wingtip.l': (0, 0, 14), 'wingtip.r': (0, 0, -14)}
	low = {'wing.l': (0, 0, -34), 'wing.r': (0, 0, 34), 'wingmid.l': (0, 0, -18), 'wingmid.r': (0, 0, 18), 'wingtip.l': (0, 0, -20), 'wingtip.r': (0, 0, 20)}
	shut = {'wing.l': (0, -40, -30), 'wing.r': (0, 40, 30), 'wingmid.l': (0, -60, -20), 'wingmid.r': (0, 60, 20), 'wingtip.l': (0, -40, 0), 'wingtip.r': (0, 40, 0)}
	spit = blow(a, 'Ranged_Magic_Shoot', 1.15, .50,
		(.34, dict(hip=('+', 0, -.08, .10), hipr=('+', -14, 0, 0), nck=(-20, 0, 0), hed=('+', 10, 0, 0), jaw=(8,), **high)),
		(.50, dict(hip=('+', 0, .14, -.06), hipr=('+', 14, 0, 0), nck=(26, 0, 0), hed=('+', -26, 0, 0), jaw=(34,), **low)),
		(.66, dict(jaw=(20,))), more=names)
	dive = blow(a, 'Dive', 1.30, .60,
		(.32, dict(hip=('+', 0, -.10, .26), hipr=('+', -20, 0, 0), rh=(.50, .60, .20), lh=(.50, .60, .20), jaw=(20,), **high)),
		(.60, dict(hip=('+', 0, .60, -.62), hipr=('+', 34, 0, 0), hed=('+', -30, 0, 0), rh=(.20, .86, -.44), lh=(.20, .86, -.44), jaw=(30,), **shut)),
		(.76, dict(hip=('+', 0, .60, -.50), rh=(.20, .40, -.70), lh=(.20, .40, -.70), **low)),
		(1.0, dict(hip=('+', 0, .20, .10), hipr=('+', -14, 0, 0), **high)), more=names)
	down = (.16 - rig['hips'].z) / rig.leg
	names_ = {n: b[n] for n in FOR_BLOWS + names if n in b}
	falls = Clip('Death_A', 2.2, keys((0, names_),
		(.16, dict(hip=add(b['hip'], (0, -.10, .14)), hipr=(-34, 10, 10), cst=(-24, 0, 0), nck=(-30, 0, 0), hed=(-20, 0, 0), jaw=(34,), rh=(.70, .30, .40), lh=(.70, .30, .40), **high)),
		(.60, dict(hip=(.10, .04, down * .34), hipr=(20, 70, 50), cst=(10, 0, 0), **shut)),
		(1.00, dict(hip=(.10, .14, down * .94), hipr=(54, 130, 24), nck=(10, 0, 0))),
		(1.14, dict(hip=(.10, .16, down), hipr=(80, 150, 6), hed=(-10, 30, 0), rh=(.80, .10, .20), lh=(.80, .20, -.10), jaw=(12,), **{**low, 'wing.l': (0, 0, 4), 'wing.r': (0, 0, -10), 'wingmid.l': (0, -30, 6), 'wingmid.r': (0, 20, -4)})),
		(1.24, dict(hip=(.10, .16, down + .07))), (1.38, dict(hip=(.10, .16, down), **{'wingtip.l': (0, -20, 2), 'wingtip.r': (0, 30, -2)})), (2.2, dict(hed=(-10, 36, 0)))))
	return a, [Clip('Idle_A', 7.5, rest, True), fly('Walking_A', 1.4, 1.0, 10, .5), fly('Running_A', 1.0, 1.15, 26, 1.0), spit, dive, struck_back(a, .5, 1, 1.2, names, high), falls, boils_up(a), cries(a, 1.6, high)]


def rammer(rig):
	"""Goreram: a hill that has decided to move. One fist, then the other; at a charge both together"""
	a = Creeper(rig, hip=(0, .02, -.10), hipr=(6, 0, 0), spn=(4, 0, 0), cst=(4, 0, 0), hed=(-10, 0, 0), rat=(.86, .62, .13), lat=(.90, .44, .13), rset=(1,), lset=(1,), rh=(.50, .45, -.70), lh=(.50, .45, -.70), rw=(-1, 0, .2), lw=(-1, 0, .2), rfree=(1,), lfree=(1,), rp=(.95, -.30, .40), lp=(.95, -.30, .40), jaw=(2,), lf=(0, -.1, .2), rf=(0, -.1, .2))
	b = a.base
	LAP = 8.2

	def rest(t):
		s, late = sin(t / 4.1 * math.tau), sin(t / 4.1 * math.tau - .8)
		p = dict(hip=add(b['hip'], (.01 * s, 0, .016 * s)), cst=add(b['cst'], (-1.8 * s, 0, 1.0 * late)), hed=add(b['hed'], (1.5 * late, 4 * sin(t / LAP * math.tau), 0)), jaw=(2 + 2 * late,))
		grind = moment(t, 1.2, 2.2, .20, .25)
		paw_ = moment(t, 4.9, 2.4, .25, .25)
		scrape = sin((t - 4.9) * 5.2) * paw_
		p = joined(p, b, dict(hed=(16 * grind - 6 * paw_, 22 * grind * sin((t - 1.2) * 4.6), 18 * grind * sin((t - 1.2) * 4.6)), cst=(7 * grind + 3 * paw_, 0, 0), hip=(0, .03 * paw_, -.02 * grind), jaw=(14 * paw_,)))
		p['rat'] = add(b['rat'], (0, .10 * paw_ - .20 * scrape, .07 * max(0, scrape)))
		return p

	walk = hauled(a, 'Walking_A', 1.90, 1.16, .10, .62, .30, .13, 9, .030, .5, .82)
	run = hauled(a, 'Running_A', 1.15, 1.34, .02, .52, .44, .13, 11, .055, 1.0, .80)
	lap = .84

	def charge(t):
		x = t / lap
		p = {}
		for k, off in (('r', 0.0), ('l', .10)):
			q = (x + off) % 1.0
			if q < .42:
				e = q / .42
				spot = (.74, 1.30 - 1.36 * e, .13)
			else:
				e = (q - .42) / .58
				spot = (.74 + .14 * sin(e * math.pi), -.06 + 1.36 * smooth(e), .13 + .46 * sin(e * math.pi))
			p[k + 'at'], p[k + 'set'] = spot, (1,)
		s = sin(x * math.tau + .5)
		return {**p, 'hip': add(b['hip'], (0, .06, .07 * s)), 'hipr': add(b['hipr'], (9 + 7 * s, 0, 0)), 'cst': add(b['cst'], (10 + 6 * s, 0, 2 * s)), 'hed': add(b['hed'], (26 - 6 * s, 0, 0)), 'jaw': (12,)}

	home = hands_up(b)
	butt = keys((0, home),
		(.44, dict(hip=add(b['hip'], (0, -.34, .10)), hipr=(-10, 0, 0), spn=(-6, 0, 0), cst=(-16, 0, 0), hed=(22, 0, 0), jaw=(8,))),
		(.56, dict(hip=add(b['hip'], (0, -.38, .10)), cst=(-18, 0, 0), hed=(28, 0, 0))),
		(.70, dict(hip=add(b['hip'], (0, .44, -.10)), hipr=(18, 0, 0), spn=(10, 0, 0), cst=(18, 0, 0), hed=(14, 0, 0), jaw=(2,))),
		(.80, dict(hip=add(b['hip'], (0, .40, -.06)), hed=(-26, 0, 0), cst=(6, 0, 0), jaw=(18,))),
		(1.05, dict(hip=add(b['hip'], (0, .32, -.06)), hed=(-20, 0, 0))), (1.60, home))
	low = (.36 - rig['hips'].z) / rig.leg
	dies = Clip('Death_A', 2.6, keys((0, home),
		(.22, dict(hip=add(b['hip'], (.03, -.16, .10)), hipr=(-14, 8, 6), cst=(-20, 10, 6), hed=(-26, 14, 10), jaw=(28,))),
		(.80, dict(hip=(.05, .04, low * .60), hipr=(16, 0, -8), cst=(12, 0, -6), hed=(10, -10, 0), rset=(0,), rh=(.74, .60, -.20), jaw=(18,))),
		(1.18, dict(hip=(.08, .16, low), hipr=(34, -8, -22), spn=(4, 0, -4), cst=(8, 0, -8), hed=(-4, -20, -18), lset=(0,), rh=(.86, .44, .10), lh=(.84, .50, .24))),
		(1.30, dict(hip=(.08, .16, low + .04))), (1.46, dict(hip=(.08, .16, low))), (2.6, dict(hed=(0, -26, -22), jaw=(10,)))))
	hit = Clip('Hit_A', .55, keys((0, home), (.09, dict(hip=add(b['hip'], (.02, -.08, .02)), hed=(-22, 14, 14), cst=(-4, 6, 4), jaw=(16,))), (.26, dict(hed=(4, 8, 4), cst=(8, 2, 0), jaw=(4,))), (.55, home)))
	up = dict(hip=add(b['hip'], (0, -.10, .30)), hipr=(-18, 0, 0), cst=(-24, 0, 0), hed=(-20, 0, 0), rset=(0,), lset=(0,), rh=(.80, .30, .40), lh=(.80, .30, .40), jaw=(30,))
	slams = {**home, 'hip': add(b['hip'], (0, .10, -.10)), 'cst': (20, 0, 0), 'hed': (-10, 0, 0)}
	return a, [Clip('Idle_A', LAP, rest, True), walk, run, Clip('Charge', lap, charge, True, speed=1.36 / (.42 * lap), wind=2.4), Clip('Melee_2H_Attack_Chop', 1.60, butt, hit=.70), hit, dies, boils_up(a), Clip('Cheer', 1.9, keys((0, home), (.45, up), (.95, {**up, 'hed': (-24, 10, 8)}), (1.15, slams), (1.9, home)))]


def scuttler(rig):
	"""Rendling: it does not walk, it arrives"""
	a = Creeper(rig, hip=(0, .04, .02), hipr=(6, 0, 0), cst=(4, 0, 0), hed=(-10, 0, 0), rat=(.24, .20, .02), lat=(.25, .15, .02), rset=(1,), lset=(1,), rh=(.55, .45, -.62), lh=(.55, .45, -.62), rw=(-1, 0, .2), lw=(-1, 0, .2), rfree=(1,), lfree=(1,), rp=(.95, -.2, .7), lp=(.95, -.2, .7), jaw=(10,), lf=(0, -.1, .2), rf=(0, -.1, .2))
	b = a.base

	def rest(t):
		s = sin(t / 1.4 * math.tau)
		quick = moment(t, .8, 1.0, .10, .10)
		worry = moment(t, 4.0, 1.6, .15, .15)
		p = dict(hip=add(b['hip'], (0, 0, .04 * s)), cst=add(b['cst'], (-3 * s, 0, 0)), hed=add(b['hed'], (3 * s, 0, 0)), jaw=(12 + 5 * s,))
		p = joined(p, b, dict(hed=(-6 * quick, 34 * quick, 28 * quick), jaw=(18 * worry * abs(sin(t * 16)),), cst=(12 * worry, 10 * sin(t * 11) * worry, 0)))
		p['rat'] = add(b['rat'], (0, .05 * worry * sin(t * 16), .03 * worry))
		return p

	home = hands_up(b)
	leap = keys((0, home), (.20, dict(hip=add(b['hip'], (0, -.20, .10)), cst=(-24, -10, 0), hed=(6, 0, 0), rset=(0,), lset=(0,), rh=(.50, .10, .84), lh=(.50, .10, .84), jaw=(34,))), (.34, dict(hip=add(b['hip'], (0, .90, .50)), hipr=(24, 0, 0), cst=(22, 0, 0), hed=(-24, 0, 0), rh=(.14, .92, -.20), lh=(.14, .92, -.20))), (.42, dict(hip=add(b['hip'], (0, .90, .20)), jaw=(2,), rh=(.10, .70, -.50), lh=(.10, .70, -.50))), (.80, home))
	rake = keys((0, home), (.18, dict(hip=add(b['hip'], (0, -.10, .10)), cst=(0, -36, 8), hed=(0, 30, 0), rset=(0,), rh=(.94, .10, .20), jaw=(24,))), (.30, dict(hip=add(b['hip'], (0, .50, .10)), cst=(14, 34, -8), hed=(-14, -26, 0), rh=(-.20, .88, -.16), jaw=(34,))), (.44, dict(cst=(12, 42, -8), rh=(-.50, .60, -.20), jaw=(8,))), (.72, home))
	low = (.09 - rig['hips'].z) / rig.leg
	dies = keys((0, home), (.12, dict(hip=add(b['hip'], (.1, -.60, .50)), hipr=(-40, 20, 20), cst=(-20, 0, 0), hed=(-30, 0, 0), rset=(0,), lset=(0,), rh=(.70, .20, .60), lh=(.70, .20, .60), jaw=(36,))), (.45, dict(hip=(.2, -1.0, low), hipr=(-120, 30, 20), rh=(.40, .60, .40), lh=(.40, .60, .40))), (.54, dict(hip=(.2, -1.04, low + .15))), (.64, dict(hip=(.2, -1.06, low), hipr=(-150, 34, 10))), (1.2, dict(rh=(.24, .50, .20), lh=(.30, .54, .10), jaw=(14,))))
	under = -rig['head'].z * 1.6 / rig.leg
	torn = Clip('Rise', .9, keys((0, {**home, 'hip': (0, 0, under), 'cst': (30, 0, 0), 'rset': (0,), 'lset': (0,), 'rh': (.40, .30, .86), 'lh': (.40, .30, .86)}), (.36, dict(hip=(0, 0, .50), cst=(-20, 0, 0), hed=(-24, 0, 0), jaw=(38,), rh=(.86, .10, .40), lh=(.86, .10, .40))), (.56, dict(hip=(0, .10, .0), rset=(1,), lset=(1,))), (.9, home)))
	return a, [Clip('Idle_A', 7.0, rest, True), hauled(a, 'Walking_A', .60, .36, -.02, .56, .10, .02, 14, .10, 1.0, .22), hauled(a, 'Running_A', .34, .42, -.06, .50, .14, .02, 18, .20, 1.6, .21), Clip('Melee_1H_Attack_Chop', .80, leap, hit=.40), Clip('Melee_1H_Attack_Slice_Diagonal', .72, rake, hit=.30), hooked_hit(a), Clip('Death_A', 1.2, dies), torn, hooked_cries(a)]
