"""How the great ones move, and those two who go on legs like men (`dreadlords.py`). The shapes of a blow, a fall and a cry are `demonclips`' own"""
import math

from demonclips import FOR_BLOWS, biped, blow, boils_up, cries, drifting, goes_down, moment, rises, struck_back, two_handed_chop, wide_slice
from motion import *

sin, cos = math.sin, math.cos


def mender(rig):
	"""Bonewright: busy, patient, a little deaf. The needle is his third leg"""
	def life(t):
		listen = moment(t, 1.0, 2.2, .25, .25)
		count = moment(t, 5.0, 2.4, .20, .25)
		tap = abs(sin((t - 5.0) * 5.4)) * count
		return dict(hed=(8 * listen + 12 * count, 26 * listen - 34 * count, 24 * listen), nck=(6 * count, -10 * count, 0), cst=(5 * count, -8 * count, 0), lh=(.10 * count, .28 * count, .52 * count + .05 * tap), yoke=(0, 0, 3 * listen), jaw=(4 * count + 5 * tap,))

	a, clips = biped(rig, 8.4, .9, life, walk=(1.35, .80, .64, .13), run=(.80, 1.25, .50, .20), lean=(4, 14), sway=(7, 8), more=lambda x, k: dict(yoke=(2 * sin(2 * x), 0, (5 + 2 * k) * sin(x - .4)), hed=(3 * sin(2 * x), 4 * sin(x), 0)),
		hip=(0, 0, -.06), hipr=(2, -4, 0), spn=(4, 0, 0), cst=(4, 3, 0), nck=(0, 0, 0), hed=(-4, 4, 0), jaw=(1,), rh=(.46, .56, -.34), rw=(.04, .10, .99), rfree=(0,), lh=(.30, .46, -.56), lfree=(1,), rp=(.7, -.6, -.2), lp=(.7, -.6, -.2), lf=(.03, .12, 0), rf=(.03, -.12, 0), lfr=(0, 10, 0), rfr=(0, 18, 0), yoke=(0, 0, 0))
	shoot = blow(a, 'Ranged_Magic_Shoot', 1.30, .58,
		(.36, dict(hip=('+', 0, -.10, -.02), hipr=('+', -4, -18, 0), cst=('+', -8, -18, 0), hed=('+', 2, 30, 0), rh=(.62, .10, .36), rw=(-.15, .90, .30), lh=(.10, .80, -.02), jaw=(3,))),
		(.58, dict(hip=('+', 0, .18, -.09), hipr=('+', 8, 12, 0), cst=('+', 12, 20, 0), hed=('+', -10, -24, 0), rh=(.14, .92, .06), rw=(0, 1, .06), lh=(.52, .10, -.40), lf=('+', 0, .22, 0), jaw=(16,))),
		(.80, dict(rh=(.14, .90, .04), jaw=(8,), lf=('+', 0, .22, 0))), more=('yoke',))
	lift = blow(a, 'Raise', 2.40, 1.20,
		(.40, dict(hip=('+', 0, 0, .02), cst=('+', -10, 0, 0), hed=('+', 2, 0, 0), rh=(.40, .40, .50), rw=(.02, .06, 1), lh=(.40, .46, .30))),
		(.62, dict(hip=('+', 0, .04, -.16), hipr=('+', 8, 0, 0), cst=('+', 18, 0, 0), hed=('+', 8, 0, 0), rh=(.40, .62, -.44), rw=(0, .02, 1), lh=(.06, .72, -.52), yoke=(8, 0, 0))),
		(.86, dict(cst=('+', 20, 0, 0), lh=(.0, .78, -.56))),
		(1.20, dict(hip=('+', 0, .02, .02), cst=('+', -8, 0, 0), hed=('+', -14, 0, 0), rh=(.42, .60, -.20), rw=(0, .02, 1), lh=(.20, .60, .56), jaw=(20,), yoke=(-8, 0, 0))),
		(1.70, dict(lh=(.30, .50, .70), hed=('+', -16, 0, 6), jaw=(16,))), more=('yoke',))
	return a, clips + [shoot, lift, struck_back(a, .55, 1, 1.0, ('yoke',), dict(yoke=(-8, 0, 10))), goes_down(a, 2.2, True, 12, lies=.17, more=dict(yoke=(10, 0, 0))), rises(a, 2.6), cries(a, 1.8, dict(rh=(.60, .30, .50), rw=(.1, 0, 1)))]


def bound(rig):
	"""Promisebound: the man walks, the arm comes along. It pulls him over to its side, and now and then it does something he did not mean"""
	def life(t):
		pull = moment(t, 1.0, 2.6, .20, .25)
		twitch = sin(t * 23) * moment(t, 1.4, 1.2, .3, .4)
		own = moment(t, 5.2, 2.2, .25, .30)
		return dict(rh=(.10 * pull + .03 * twitch, .34 * pull, .50 * pull + .04 * twitch), cst=(4 * pull + 6 * own, 6 * pull, -7 * pull), hed=(6 * pull + 14 * own, -30 * pull + 12 * own, -6 * pull + 8 * own), lh=(-.10 * pull, .20 * pull, .22 * pull), jaw=(10 * own + 6 * pull,))

	a, clips = biped(rig, 7.9, 1.1, life, walk=(1.20, .92, .62, .11), run=(.74, 1.45, .48, .18), lean=(5, 14), sway=(7, 9), more=lambda x, k: dict(cst=(0, 5 * sin(x), -4), rh=(0, .10 * sin(x), .02 * sin(2 * x))),
		hip=(0, 0, -.05), hipr=(2, -6, -2), spn=(3, -2, -3), cst=(6, -4, -7), nck=(0, 0, 2), hed=(-6, 10, 9), jaw=(2,), rh=(.30, .20, -.90), lh=(.42, .22, -.70), rfree=(1,), lfree=(.2,), lw=(.10, .80, -.42), rp=(.8, -.5, .1), lp=(.7, -.7, -.2), lf=(.04, .12, 0), rf=(.06, -.12, 0), lfr=(0, 12, 0), rfr=(0, 24, 0))
	chop = blow(a, 'Melee_2H_Attack_Chop', 1.45, .62,
		(.38, dict(hip=('+', 0, -.12, .02), hipr=('+', -6, -16, 0), cst=('+', -22, -22, 4), hed=('+', 12, 24, 0), rh=(.46, -.02, .86), lh=(.40, .60, -.10), jaw=(10,))),
		(.50, dict(cst=('+', -25, -26, 5), rh=(.46, -.14, .86), lf=('+', 0, .14, .09))),
		(.62, dict(hip=('+', 0, .24, -.18), hipr=('+', 16, 14, 0), spn=('+', 10, 4, 0), cst=('+', 28, 20, -4), hed=('+', -28, -16, 0), rh=(.04, .84, -.46), lh=(.60, -.20, -.30), lf=('+', 0, .30, 0), rfr=(28, 20, 0), jaw=(24,))),
		(.74, dict(rh=(.0, .72, -.62), cst=('+', 32, 22, -4))), (1.02, dict(cst=('+', 30, 22, -4), lf=('+', 0, .30, 0))))
	# (his own hand and his own sword; the arm swings after)
	cut = blow(a, 'Melee_2H_Attack_Slice', 1.30, .50,
		(.30, dict(hip=('+', .02, -.06, -.02), hipr=('+', 0, 22, 0), cst=('+', 0, 30, 4), hed=('+', 0, -36, 0), lh=(.76, -.16, .22), lw=(.50, -.70, .50), lfree=(0,))),
		(.50, dict(hip=('+', 0, .18, -.10), hipr=('+', 6, -14, 0), cst=('+', 12, -24, -4), hed=('+', -8, 26, 0), lh=(.10, .92, -.06), lw=(-.20, .96, .0), rf=('+', 0, .26, 0))),
		(.64, dict(cst=('+', 12, -36, -6), lh=(-.40, .66, -.16), lw=(-.88, .40, -.10), rh=(.80, .10, -.20), rf=('+', 0, .26, 0))),
		(.86, dict(cst=('+', 10, -34, -6), rf=('+', 0, .26, 0))))
	change = blow(a, 'Change', 2.60, 1.30,
		(.40, dict(hip=('+', 0, 0, -.18), hipr=('+', 10, 0, 0), spn=('+', 14, 0, 0), cst=('+', 24, 0, 0), hed=('+', 24, 0, 0), rh=(.10, .50, -.30), lh=(-.20, .56, -.16), jaw=(8,))),
		(.80, dict(cst=('+', 26, 6, 4), rh=(.12, .52, -.24), hed=('+', 26, 10, 6))), (.95, dict(cst=('+', 26, -8, -6), hed=('+', 24, -10, -8))), (1.10, dict(cst=('+', 28, 6, 4), rh=(.10, .46, -.34))),
		(1.30, dict(hip=('+', 0, -.02, .03), spn=('+', -10, 0, 0), cst=('+', -26, 0, 0), hed=('+', -26, 0, 0), rh=(.92, .06, .36), lh=(.80, .06, .10), jaw=(36,))),
		(1.95, dict(cst=('+', -24, 8, 0), rh=(.92, .02, .40), hed=('+', -26, 10, 0), jaw=(32,))))
	return a, clips + [chop, cut, change, struck_back(a, .55, -1, 1.1), goes_down(a, 2.0, False, 14, lies=.17), rises(a, 2.4), cries(a, 1.7, dict(rh=(.70, .30, .70)))]


def hulking(rig):
	"""Dreadhulk: every step is decided beforehand. Those in its chest never stop"""
	def hands(t, much=1.0):
		out = {}
		for number, (rate, late) in enumerate(((1, 0.0), (2, 1.3), (1, 2.6), (2, 4.1))):
			x = t * rate + late
			grab = max(0, sin(x)) ** 3
			out['grasp%d' % (number + 1)] = ((-22 * sin(x) - 14 * grab) * much, 16 * much * sin(x * 2 + 1), 9 * much * cos(x))
		return out

	LONG = 9.0

	def life(t):
		look = moment(t, 1.4, 2.6, .25, .25)
		knock = moment(t, 5.6, 2.2, .20, .25)
		thud = math.exp(-(((t - 6.35) / .08) ** 2)) + math.exp(-(((t - 6.95) / .08) ** 2))
		# (it strikes itself on the chest, twice, and it is quieter in there)
		return dict(hed=(6 * look + 20 * knock, 36 * look * sin((t - 1.4) * 2.4), 0), cst=(6 * knock + 4 * thud, 8 * knock, 0), lh=(-.62 * knock, .34 * knock + .10 * thud, .66 * knock), jaw=(12 * look,), **hands(t / LONG * math.tau * 4, 1.3 - .9 * knock))

	base = hands(0, 0)
	a, clips = biped(rig, LONG, 1.4, life, walk=(2.05, 1.62, .66, .24), run=(1.25, 2.45, .52, .34), lean=(4, 12), sway=(7, 8), more=lambda x, k: hands(x, 1.2),
		hip=(0, 0, -.06), hipr=(2, -4, 0), spn=(2, 0, 0), cst=(2, 0, 0), nck=(0, 0, 0), hed=(-8, 4, 0), jaw=(3,), rh=(.40, .34, -.80), rw=(.30, .86, -.10), rfree=(.15,), lh=(.46, .32, -.80), lfree=(1,), rp=(.9, -.4, 0), lp=(.9, -.4, 0), lf=(.04, .12, 0), rf=(.05, -.12, 0), lfr=(0, 12, 0), rfr=(0, 22, 0), **base)
	names = tuple(base)
	stomp = blow(a, 'Stomp', 1.90, .86,
		(.46, dict(hip=('+', -.05, -.10, .05), hipr=('+', -10, 0, 6), cst=('+', -14, 0, 0), hed=('+', 12, 0, 0), rf=('+', 0, .42, .46), rfr=(-20, 14, 0), rh=(.80, .10, .20), lh=(.80, .10, .24), jaw=(20,))),
		(.72, dict(rf=('+', 0, .46, .52), cst=('+', -16, 0, 0))),
		(.86, dict(hip=('+', .02, .16, -.16), hipr=('+', 14, 0, -3), cst=('+', 22, 0, 0), hed=('+', -20, 0, 0), rf=('+', 0, .46, 0), rfr=(0, 14, 0), rh=(.70, .30, -.50), lh=(.70, .30, -.46), jaw=(30,))),
		(1.10, dict(hip=('+', .02, .16, -.13), rf=('+', 0, .46, 0))), (1.50, dict(rf=('+', 0, .20, .06))), more=names)
	# (takes what lies there, looks at it, and there is one more in the cage)
	devour = blow(a, 'Devour', 3.00, 1.60,
		(.60, dict(hip=('+', 0, .10, -.34), hipr=('+', 22, 0, 0), spn=('+', 16, 0, 0), cst=('+', 26, 12, 0), hed=('+', -10, 0, 0), lh=(.04, .72, -.66), lf=('+', 0, .14, 0), rh=(.70, .0, -.40))),
		(.80, dict(lh=(.02, .66, -.72))),
		(1.25, dict(hip=('+', 0, 0, -.02), hipr=('+', -4, 0, 0), spn=('+', -4, 0, 0), cst=('+', -14, 0, 0), hed=('+', -8, 0, 0), lh=(.24, .66, .62), jaw=(34,), lf=('+', 0, .14, 0))),
		(1.60, dict(cst=('+', -10, 4, 0), hed=('+', -4, 0, 0), lh=(-.10, .44, .56), jaw=(38,))),
		(1.78, dict(jaw=(4,), hed=('+', 14, 0, 0))), (2.0, dict(jaw=(22,), hed=('+', 6, 0, 0))), (2.16, dict(jaw=(4,), hed=('+', 14, 0, 0), lh=(.10, .40, .20))), more=names)
	return a, clips + [two_handed_chop(a, long=1.95, hit=.86, more=names), wide_slice(a, long=1.90, hit=.80, more=names), stomp, devour, struck_back(a, .65, 1, .6, names), goes_down(a, 2.8, True, 8, lies=.30), rises(a, 3.2), cries(a, 2.2, dict(rh=(.86, .16, .34), lh=(.86, .16, .40), jaw=(38,)))]


def mother(rig):
	"""Mother Rend: from the waist up she is a queen at a feast, from the waist down something that lives under stones"""
	turns = (.42, 1.10, 1.85, 2.62)

	def feet(x, much, reach=8.0):
		"""(the eight go in two fours, turn about, as a spider's do)"""
		out = {}
		for number, turn_ in enumerate(turns):
			for side, k in (('.l', 1), ('.r', -1)):
				q = (x / math.tau + (.5 if (number + (k > 0)) % 2 else 0) + .04 * number) % 1.0
				if q < .60:
					swing, up = 1 - 2 * q / .60, 0
				else:
					e = (q - .60) / .40
					swing, up = -1 + 2 * smooth(e), sin(e * math.pi)
				lift = 13 * up * much
				out['rib%d%s' % (number + 1, side)] = (-reach * swing * much - cos(turn_) * lift, 0, k * sin(turn_) * lift)
				out['ribfoot%d%s' % (number + 1, side)] = (cos(turn_) * lift * .8, 0, -k * sin(turn_) * lift * .8)
		return out

	def low(x, much=1.0):
		"""(the two hands below never leave what she carries)"""
		s, late = sin(x), sin(x - 1.1)
		return {'under.l': (3 * s * much, 0, 3 * late * much), 'under.r': (3 * late * much, 0, -3 * s * much), 'underfore.l': (6 * late * much, 5 * s * much, 0), 'underfore.r': (6 * s * much, -5 * late * much, 0), 'womb': (0, 0, 1.5 * s * much), 'sleep1': (0, 44 * s, 7 * late), 'sleep2': (0, -38 * late, -8 * s), 'sleep4': (0, 34 * s, 9 * late)}

	LONG = 9.6

	def life(t):
		sing = moment(t, 1.2, 3.0, .25, .25)
		one = moment(t, 6.0, 1.6, .25, .30)
		out = dict(hed=(16 * sing, 10 * sing * sin(t * 1.6), 16 * sing), cst=(5 * sing, 0, 4 * sing * sin(t * 1.6)), lh=(-.30 * sing, .24 * sing, .30 * sing), rh=(-.20 * sing, .16 * sing, .10 * sing), jaw=(3 * sing * (1 + sin(t * 5)),), womb=(0, 6 * sin(t * 13) * one, 5 * sin(t * 11) * one))
		# (one of the eight is lifted, felt with, and set down)
		out['rib1.r'] = (-15 * one, 0, 0)
		out['ribfoot1.r'] = (16 * one + 9 * one * sin(t * 9), 0, 0)
		return out

	base = {**{n: (0, 0, 0) for n in feet(0, 0)}, **{n: (0, 0, 0) for n in low(0)}}
	a, clips = drifting(rig, LONG, life, .010, (3, 9), lambda x, k: {**low(x), **(feet(x * (1 if k < 2 else 2), 1.0 if k == 1 else 1.35) if k else {})}, None,
		hip=(0, 0, 0), hipr=(0, 0, 0), spn=(0, 0, 0), cst=(0, 0, 0), nck=(0, 0, 0), hed=(2, 0, 0), jaw=(0,), rh=(.66, .30, -.44), lh=(.60, .40, -.30), rp=(.8, -.6, -.2), lp=(.8, -.6, -.2), **base)
	names = tuple(base)
	both = blow(a, 'Melee_Dualwield_Attack_Chop', 1.40, .58,
		(.36, dict(hip=('+', 0, -.08, .03), cst=('+', -18, 0, 0), hed=('+', 12, 0, 0), rh=(.56, .02, .80), lh=(.56, .02, .80), jaw=(12,), **{'rib1.l': (-24, 0, 0), 'rib1.r': (-24, 0, 0)})),
		(.58, dict(hip=('+', 0, .14, -.05), hipr=('+', 10, 0, 0), spn=('+', 8, 0, 0), cst=('+', 26, 0, 0), hed=('+', -26, 0, 0), rh=(-.06, .88, -.30), lh=(-.06, .88, -.24), jaw=(28,), **{'rib1.l': (0, 0, 0), 'rib1.r': (0, 0, 0)})),
		(.72, dict(rh=(-.24, .72, -.46), lh=(-.24, .72, -.40))), more=names)
	rake = blow(a, 'Melee_2H_Attack_Slice', 1.30, .50,
		(.30, dict(hipr=('+', 0, -16, 0), cst=('+', 0, -28, -4), hed=('+', 0, 40, 4), rh=(.92, -.10, .16), lh=(.10, .50, -.20))),
		(.50, dict(hip=('+', 0, .10, -.02), hipr=('+', 4, 12, 0), cst=('+', 10, 24, 4), hed=('+', -8, -30, 0), rh=(.10, .94, .02), jaw=(14,))),
		(.64, dict(cst=('+', 10, 36, 6), rh=(-.56, .66, .06), lh=(.70, -.20, -.20))), more=names)
	# (she bears down; all of the skirt opens, and what falls out of it gets up)
	wide = {n: v for number, turn_ in enumerate(turns) for side, k in (('.l', 1), ('.r', -1)) for n, v in (('rib%d%s' % (number + 1, side), (-cos(turn_) * 17, 0, k * sin(turn_) * 17)), ('ribfoot%d%s' % (number + 1, side), (cos(turn_) * 14, 0, -k * sin(turn_) * 14)))}
	birth = blow(a, 'Birth', 3.00, 1.70,
		(.50, dict(hip=('+', 0, 0, .06), cst=('+', 14, 0, 0), hed=('+', 18, 0, 0), rh=(.16, .46, -.42), lh=(.16, .46, -.42), **{'under.l': (8, 0, -10), 'under.r': (8, 0, 10)})),
		(.95, dict(cst=('+', 18, 0, 3), womb=(0, 9, 7), hed=('+', 20, 6, 0), jaw=(8,))), (1.15, dict(womb=(0, -9, -8), cst=('+', 18, 0, -3))), (1.35, dict(womb=(0, 9, 8), hed=('+', 14, -6, 0))),
		(1.70, dict(hip=('+', 0, 0, -.13), spn=('+', -8, 0, 0), cst=('+', -24, 0, 0), hed=('+', -26, 0, 0), womb=(0, 0, 0), rh=(.90, -.06, -.20), lh=(.90, -.06, -.20), jaw=(32,), **wide)),
		(2.20, dict(hip=('+', 0, 0, -.11), hed=('+', -24, 8, 4), jaw=(26,), rh=(.88, -.02, -.24), lh=(.88, -.02, -.24))), more=names)
	scream = blow(a, 'Scream', 2.00, .80,
		(.50, dict(hip=('+', 0, -.04, -.05), cst=('+', 20, 0, 0), hed=('+', 26, 0, 0), rh=(-.10, .40, .30), lh=(-.10, .40, .30))),
		(.80, dict(hip=('+', 0, .06, .05), cst=('+', -16, 0, 0), nck=('+', 10, 0, 0), hed=('+', -20, 0, 0), rh=(.78, .30, .44), lh=(.78, .30, .44), jaw=(38,))),
		(1.10, dict(hed=('+', -18, 9, 6))), (1.35, dict(hed=('+', -18, -9, -6), rh=(.80, .26, .48), lh=(.80, .26, .48))), more=names)
	b = a.base
	names_ = {n: b[n] for n in FOR_BLOWS + names if n in b}
	fall = (.30 - rig['hips'].z) / rig.leg
	flat = {n: v for number, turn_ in enumerate(turns) for side, k in (('.l', 1), ('.r', -1)) for n, v in (('rib%d%s' % (number + 1, side), (-cos(turn_) * 58, 0, k * sin(turn_) * 58)), ('ribfoot%d%s' % (number + 1, side), (cos(turn_) * 34, 0, -k * sin(turn_) * 34)))}
	half = {n: tuple(.42 * q for q in v) for n, v in flat.items()}
	dies = Clip('Death_A', 3.0, keys((0, names_),
		(.20, dict(hip=add(b['hip'], (0, -.08, .04)), spn=(-8, 0, 0), cst=(-24, 8, 6), hed=(-28, 12, 10), rh=(.80, .20, .40), lh=(.80, .20, .46), jaw=(34,), **{'under.l': (-20, 0, 16), 'under.r': (-20, 0, -16)})),
		(1.00, dict(hip=(0, .03, fall * .45), cst=(10, -4, -4), hed=(16, -10, 0), rh=(.40, .50, -.40), lh=(.30, .60, -.20), jaw=(12,), **half)),
		(1.70, dict(hip=(0, .06, fall), hipr=(14, 0, -6), spn=(18, 0, -4), cst=(26, 0, -8), hed=(20, -16, -10), rh=(.62, .50, -.50), lh=(.56, .60, -.46), **flat)),
		(1.84, dict(hip=(0, .06, fall + .02))), (2.0, dict(hip=(0, .06, fall))), (3.0, dict(hipr=(22, 0, -10), spn=(24, 0, -8), cst=(32, 0, -12), hed=(26, -24, -12)))))
	return a, clips + [both, rake, birth, scream, struck_back(a, .60, 1, .8, names), dies, boils_up(a), cries(a, 2.2, dict(rh=(.84, .10, .40), lh=(.84, .10, .40)))]


def king(rig):
	"""Aldrec: thirty years of drill are left in the body when everything else has gone. Straight, slow, exact; and then a gulp of water comes up"""
	def life(t):
		look = moment(t, 1.0, 3.0, .25, .25)
		choke = moment(t, 5.6, 2.0, .15, .30)
		heave = abs(sin((t - 5.6) * 5.5)) * choke
		return dict(hed=(-4 * look + 16 * choke - 6 * heave, 40 * look * sin((t - 1.0) * 2.1), 0), cst=(12 * choke + 7 * heave, 6 * look * sin((t - 1.0) * 2.1), 0), lh=(-.34 * choke, .30 * choke, .60 * choke), jaw=(20 * heave,), hip=(0, 0, -.02 * choke))

	a, clips = biped(rig, 9.2, .8, life, walk=(1.50, 1.02, .64, .10), run=(.92, 1.50, .50, .17), lean=(2, 10), sway=(5, 6), more=None,
		hip=(0, 0, -.04), hipr=(0, -8, 0), spn=(0, 0, 0), cst=(0, 4, 0), nck=(0, 0, 0), hed=(3, 4, 0), jaw=(1,), rh=(.42, .16, -.82), rw=(.24, .80, -.46), rfree=(.25,), lh=(.38, .18, -.80), lfree=(1,), rp=(.6, -.8, -.2), lp=(.6, -.8, -.2), lf=(.03, .12, 0), rf=(.05, -.12, 0), lfr=(0, 8, 0), rfr=(0, 24, 0))
	drown = blow(a, 'Drown', 2.30, 1.10,
		(.50, dict(cst=('+', 8, 12, 0), hed=('+', 6, -8, 0), lh=(.16, .74, -.56), lp=(1, 0, -.4), rw=(.30, .30, -.90))),
		(.80, dict(lh=(.14, .84, -.36), hip=('+', 0, .04, -.04))),
		(1.10, dict(hip=('+', 0, 0, .02), cst=('+', -10, -6, 0), hed=('+', -8, 0, 0), lh=(.34, .56, .66), lp=(1, 0, .2), jaw=(18,))),
		(1.60, dict(lh=(.36, .52, .70), cst=('+', -12, -6, 0), jaw=(14,))), (1.85, dict(lh=(.30, .60, .20), jaw=(2,))))
	command = blow(a, 'Command', 2.20, .95,
		(.50, dict(hip=('+', 0, -.04, 0), cst=('+', -6, -12, 0), hed=('+', 0, 10, 0), rh=(.40, .10, .66), rw=(.06, -.10, 1), rfree=(0,))),
		(.95, dict(hip=('+', 0, .10, -.04), hipr=('+', 4, 6, 0), cst=('+', 8, 10, 0), hed=('+', -8, -6, 0), rh=(.22, .94, .12), rw=(0, 1, .10), jaw=(24,), lf=('+', 0, .18, 0))),
		(1.60, dict(rh=(.22, .92, .10), jaw=(10,), lf=('+', 0, .18, 0))))
	salute = blow(a, 'Cheer', 2.40, None, (.60, dict(hip=('+', 0, 0, .01), cst=('+', -4, 0, 0), hed=('+', -2, -4, 0), rh=(.20, .46, .28), rw=(0, .04, 1), rfree=(0,), lh=(.44, -.10, -.76))), (1.60, dict(hed=('+', 12, -4, 0), rh=(.18, .48, .26))))
	return a, clips + [two_handed_chop(a, long=1.65, hit=.72), wide_slice(a, long=1.50, hit=.60), drown, command, struck_back(a, .60, 1, .7), goes_down(a, 2.6, True, 10, lies=.17), rises(a, 3.0), salute]
