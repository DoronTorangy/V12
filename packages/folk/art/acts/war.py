"""On the field, on the road, and at the fire after it. What a fighter does with the weapon in the hand is made with it (`armed`), all else with empty hands"""
import math
from motion import Clip, add, gait
from .player import act, lasting, living, made_by, striding


# ================================================================ with what they hold
def looks_round(w):
	"""After it: he turns his head over the whole field, and the body goes after it. What he sees he takes in slowly"""
	b = w.base
	def way(turn, down=0, lean=0): return dict(hed=add(b['hed'], (down, turn, lean)), cst=add(b['cst'], (3, turn * .34, 0)), spn=add(b['spn'], (1, turn * .12, 0)), hipr=add(b['hipr'], (0, turn * .16, 0)), hip=add(b['hip'], (turn * .0006, 0, -.01)))
	return act(w, 'Look_Round', 6.0, (.9, way(-34, 4)), (1.7, way(-40, 8, 2)), (2.7, way(4, 12)), (3.5, way(36, 5)), (4.3, way(42, 9, -2)), (5.2, way(8, 18)), deep=1.8, slow=2.0)


def cries(w):
	"""The weapon goes up over the head, and everything he has comes out of him. (The mouth is the film's)"""
	b = w.base
	gather = dict(hip=add(b['hip'], (0, -.02, -.14)), hipr=(10, 0, 0), spn=(12, 0, 0), cst=(16, 0, 0), hed=(10, 0, 0), rh=(.24, .30, -.60), lh=(.30, .20, -.70), rf=(.10, -.16, 0), lf=(.08, .18, 0), rw=(-.1, .7, .7))
	up = dict(hip=(0, .04, -.03), hipr=(-4, -4, 0), spn=(-7, 0, 0), cst=(-15, -4, 0), hed=(-20, 4, 0), rh=(.26, .16, .90), rw=(.02, .15, 1), rp=(1, 0, 0), rf=(.10, -.16, 0), lf=(.08, .18, 0), rsh=(0, 12))
	empty = {} if w.full['l'] else dict(lh=(.60, .16, -.50), lp=(1, -.7, 0), grip=(0,))
	shook = dict(up, rh=(.26, .20, .84), cst=(-11, -3, 0), hed=(-17, 3, 0))
	if w.free: up, shook = dict(up, rw=(-.5, -.3, .9), re=(0, .3, 1)), dict(shook, rw=(-.5, -.3, .9), re=(0, .3, 1))
	return act(w, 'Battle_Cry', 3.4, (.50, gather), (.86, dict(up, **empty)), (1.10, dict(shook, **empty)), (1.34, dict(up, **empty)), (1.60, dict(shook, **empty)), (1.86, dict(up, **empty)), (2.4, dict(shook, **empty)), marks=[('cry', .74), ('cry ends', 2.4)], deep=1.4)


def charge_starts(w):
	"""Down into the knees, the weight goes over the front foot, the first step pushes off. It ends in the first stride: `Running_A` goes on from it (blend .15)"""
	b = w.base
	down = dict(hip=add(b['hip'], (0, -.08, -.16)), hipr=(9, 0, 0), spn=(9, 0, 0), cst=(9, 0, 0), hed=(-14, 0, 0), rf=(.08, -.30, 0), rfr=(18, 18, 0), lf=(.06, .16, 0))
	over = dict(down, hip=add(b['hip'], (0, .22, -.15)), hipr=(18, 0, 0), spn=(9, 0, 0), cst=(9, 0, 0), hed=(-22, 0, 0), rfr=(48, 14, 0))
	push = dict(over, hip=add(b['hip'], (0, .34, -.10)), rf=(.05, .10, .20), rfr=(40, 8, 0), lf=(.04, -.04, 0), lfr=(24, 6, 0))
	return act(w, 'Charge_Start', 1.0, (.42, down), (.58, dict(down, hip=add(b['hip'], (0, -.09, -.18)))), (.80, over), (1.0, push), end=None, marks=[('foot', .95)])


def belly(w):
	"""The empty hand pressed on the wound, low on that side; the trunk bent over it"""
	k = w.other if w.hand == 'r' and w.full['r'] else w.hand
	if w.hand == 'r' and not w.full['r']: k = 'l'
	return {k + 'chest': (1, -.16, .26, -.46), k + 'p': (1, -.6, -.2), 'grip': (0,)}


def staggers(w):
	"""Wounded, and still going: the one foot drags, the body falls towards every step and is caught again"""
	def more(x, said):
		return dict(hip=add(said['hip'], (.05 * math.sin(x + .4), .03 * math.sin(x * 2), -.02 * max(0, math.sin(x)))), hed=add(said['hed'], (10 + 5 * math.sin(x * 2 + .5), 5 * math.sin(x), 5 * math.sin(x + .8))), cst=add(said['cst'], (6 * math.sin(x * 2), 0, 6 * math.sin(x + .3))))
	return striding(w, 'Wounded_Stagger', 1.9, belly(w), more, deep=2.0, reach=.40, stand=.66, crouch=.13, bounce=.035, lift=.08, lean=26, sway=16, twist=9, arms=.10, wide=.05, heel=18, limp=.75, roll=6)


def stands_wounded(w):
	"""Standing with it, for as long as he can"""
	b = w.base
	pose = dict(belly(w), hip=add(b['hip'], (.02, -.02, -.10)), hipr=add(b['hipr'], (8, 0, 3)), spn=add(b['spn'], (9, 0, 3)), cst=add(b['cst'], (12, 0, 4)), hed=add(b['hed'], (6, 0, 5)), rf=(.08, -.10, 0), lf=(.08, .08, 0))
	return lasting(w, 'Wounded_Stand', 4.8, pose, lambda x, held: dict(hip=add(held['hip'], (.018 * math.sin(x), .012 * math.sin(x * 2), -.012 * max(0, math.sin(x)))), hed=add(held['hed'], (5 * math.sin(x), 0, 0))), deep=2.4, slow=1.6)


def walks_tired(w):
	"""A long way behind him, and the weapon is heavy"""
	return striding(w, 'Tired_Walk', 1.7, None, lambda x, said: dict(hed=add(said['hed'], (13, 3 * math.sin(x), 0)), rsh=(0, -5), lsh=(0, -5)), deep=1.4, reach=.44, stand=.66, crouch=.08, bounce=.022, lift=.07, lean=13, sway=10, twist=5, arms=.10, wide=.03, heel=20, roll=4)


ARMED = (looks_round, cries, charge_starts, staggers, stands_wounded, walks_tired)


# ================================================================ with empty hands
def crawls(w):
	"""On the belly, elbow by elbow, the one leg pushing, the other only coming along"""
	long, stroke = 2.4, .34
	size = w.player.size
	pose = dict(hip=(0, 0, -.99), hipr=(84, 0, 0), spn=(-6, 0, 0), cst=(-14, 0, 0), hed=(-34, 0, 0), rp=(1, .4, 0), lp=(1, .4, 0), lleg=(1, -3, 5, 5))
	def hand(p, side):
		p %= 1.0
		if p < .62: return (1, side * .22, (.98 - stroke * p / .62) * size, .04)
		q = (p - .62) / .38
		ease = q * q * (3 - 2 * q)
		return (1, side * (.22 + .07 * math.sin(math.pi * q)), (.98 - stroke * (1 - ease)) * size, .04 + .10 * math.sin(math.pi * q))
	def more(x, held):
		p = x / math.tau
		push = .5 + .5 * math.cos(x)
		return dict(rworld=hand(p, -1), lworld=hand(p + .5, 1), rleg=(1, 3 + 11 * push, 8 + 38 * push, 8 + 44 * push), hipr=(84, 7 * math.sin(x), 5 * math.sin(x)), cst=(-14 + 3 * math.sin(x * 2), 12 * math.cos(x), 0), hed=add(held['hed'], (6 * math.sin(x * 2), -10 * math.cos(x), 5 * math.sin(x))), hip=(.02 * math.sin(x), .02 * math.sin(x * 2), -.99))
	return lasting(w, 'Wounded_Crawl', long, pose, more, deep=1.6, slow=1.2, speed=stroke * size / (.62 * long), marks=[('hand', .1), ('hand', 1.3)])


def startled(w):
	"""Something was heard: the head comes up, looks for it on the one side, on the other, finds it, and the feet already go back. Then turn him and play `Run_Scared`"""
	still = dict(hip=(0, 0, -.02), cst=(4, 0, 0), hed=(16, 4, 0))
	hears = dict(hip=(0, -.02, 0), hipr=(0, -3, 0), spn=(-1, -4, 0), cst=(-2, -10, 0), hed=(-8, -36, 0), rsh=(0, 5), lsh=(0, 5), lids=(-3, 0, 0))
	other = dict(hears, hipr=(0, 5, 0), spn=(0, 5, 0), cst=(1, 14, 0), hed=(-5, 42, 0))
	sees = dict(hip=(.02, -.12, -.10), hipr=(-3, 4, 0), spn=(-2, 4, 0), cst=(-4, 10, 0), hed=(0, 20, 0), rf=(.10, -.34, 0), rfr=(24, 22, 0), rh=(.34, .40, -.44), lh=(.34, .46, -.34), rsh=(0, 10), lsh=(0, 10), rp=(1, -.4, -.2), lp=(1, -.4, -.2), lids=(-4, 0, 0))
	goes = dict(sees, hip=(0, -.22, -.12), hipr=(-4, -16, 0), cst=(-2, -10, 0), hed=(0, 26, 0))
	return act(w, 'Startled', 2.4, (.35, still), (.55, hears), (.95, hears), (1.20, other), (1.55, other), (1.90, sees), (2.4, goes), end=None, marks=[('hear', .45), ('see', 1.65)], deep=1.6, slow=.8)


def refugee_bundle(w):
	"""Of a crowd that flees, the first: a bundle held to the chest, bent over it, quick small steps"""
	pose = dict(rchest=(1, -.18, .36, -.20), lchest=(1, -.18, .40, -.34), rp=(1, -.5, -.4), lp=(1, -.5, -.4))
	return striding(w, 'Refugee_Walk_1', 1.15, pose, lambda x, said: dict(hed=add(said['hed'], (9, 6 * math.sin(x), 0))), reach=.46, stand=.62, crouch=.07, bounce=.022, lift=.08, lean=15, sway=6, twist=4, arms=0, heel=22)


def refugee_load(w):
	"""The second: a sack over the right shoulder, held with that hand, the back bent under it"""
	pose = dict(rchest=(1, .31, .20, .38), rp=(.6, .3, -.8), rw=(-.2, -.6, .8), re=(-.2, .5, .9), rfree=(0,))
	def more(x, said): return dict(hed=add(said['hed'], (4, 6, 5)), cst=add(said['cst'], (8, 0, 4)), lh=(.26, .16 * math.cos(x - .2) - .02, -.88))
	return striding(w, 'Refugee_Walk_2', 1.45, pose, more, reach=.44, stand=.66, crouch=.10, bounce=.026, lift=.08, lean=22, sway=12, twist=4, arms=0, heel=20, wide=.03, roll=5)


def refugee_worn(w):
	"""The third: the arms hang, the head hangs, one foot is hurt; a look aside now and then at nothing"""
	def more(x, said): return dict(hed=add(said['hed'], (18, 8 * math.sin(x), 3)), rsh=(0, -7), lsh=(0, -7))
	return striding(w, 'Refugee_Walk_3', 1.75, None, more, reach=.36, stand=.68, crouch=.07, bounce=.02, lift=.05, lean=12, sway=11, twist=4, arms=.07, heel=15, limp=.6, wide=.03)


def walks_looking_back(w):
	"""Four steps: he walks on, turns to look back over the left shoulder, and walks on"""
	lap = 1.3
	fn, speed = gait(w.player, lap, reach=.50, stand=.62, crouch=.05, bounce=.022, lift=.09, lean=8, sway=6, twist=6, arms=.14, heel=24)
	long = lap * 4
	def walk(t):
		said = fn(t % lap)
		q = t / long
		look = min(max((q - .22) / .16, 0), 1) * min(max((.74 - q) / .16, 0), 1)
		look = look * look * (3 - 2 * look)
		return dict(said, hed=add(said['hed'], (2 * look, 54 * look, 6 * look)), cst=add(said['cst'], (-3 * look, 26 * look, 0)), spn=add(said['spn'], (0, 14 * look, 0)), hipr=add(said['hipr'], (0, 6 * look, 0)))
	return Clip('Walk_LookBack', long, living(w, walk, long), True, speed=speed, wind=speed, marks=[('look', long * .38)])


def into_light(w):
	"""Slow steps into a light that is too bright: the arm before the eyes. Then, lap after lap, only the steps"""
	pose = dict(rhead=(1, .06, 1.15, .36), rp=(1, 0, -.4), rw=(-1, 0, .1), re=(-.3, .2, 1), rfree=(0,))
	def more(x, said): return dict(hed=add(said['hed'], (6, 12, 6)), cst=add(said['cst'], (-3, -4, 0)), lh=(.30, .22 + .05 * math.sin(x), -.84))
	return striding(w, 'Into_Light', 2.6, pose, more, deep=1.3, reach=.34, stand=.70, crouch=.05, bounce=.014, lift=.07, lean=-2, sway=8, twist=4, arms=0, heel=16)


# ---- at the fire
SITTING = dict(hip=(0, -.10, -.985), hipr=(-14, 0, 0), spn=(18, 0, 0), cst=(24, 0, 0), hed=(12, 0, 0), lf=(.06, .44, 0), rf=(.08, .35, 0), lfr=(-4, 10, 0), rfr=(0, 14, 0), lk=(.12,), rk=(.12,),
	rworld=(1, -.06, .42, .46), lworld=(1, .06, .46, .42), rp=(1, .1, .1), lp=(1, .1, .1))


def sits_down(w):
	"""Down on the ground, as somebody does whose legs have had enough: a hand on the ground first, then all of him at once"""
	low = dict(hip=(0, -.16, -.52), hipr=(20, 0, 0), spn=(16, 0, 0), cst=(16, 0, 0), hed=(4, 0, 0), rworld=(.5, -.36, -.14, .16), rh=(.40, .0, -.80), lh=(.30, .40, -.66), lf=(.05, .22, 0), rf=(.08, .06, 0), rfr=(20, 18, 0), rp=(1, -.8, 0))
	plumps = dict(low, hip=(0, -.14, -.985), hipr=(-20, 0, 0), spn=(14, 0, 0), cst=(18, 0, 0), hed=(14, 0, 0), rworld=(1, -.36, -.26, .05), rfr=(0, 16, 0), lf=(.06, .36, 0), rf=(.08, .26, 0))
	return act(w, 'Sit_Down', 3.0, (.25, dict(hed=(12, 0, 0), cst=(7, 0, 0))), (.95, low), (1.30, plumps), (1.55, dict(plumps, cst=(14, 0, 0), hed=(8, 0, 0))), (2.3, SITTING), (3.0, SITTING), end=None, marks=[('sit', 1.28)])


def sits_at_fire(w):
	"""The arms over the knees, the head sinks, jerks up once, and sinks again"""
	def more(x, held):
		p = x / math.tau
		sink = (1 - math.cos(math.pi * min(p / .72, 1))) / 2 if p < .72 else max(0, 1 - (p - .72) / .05)
		return dict(hed=add(held['hed'], (22 * sink, 3 * math.sin(x), 5 * sink)), cst=add(held['cst'], (5 * sink, 0, 0)))
	return lasting(w, 'Sit_Fire', 9.0, SITTING, more, deep=1.5, slow=3.0)


def eats(w):
	"""Sitting as in `Sit_Fire`, with something in the right hand: a bite now and then, and long nothing, chewing. He looks at none of it"""
	def more(x, held):
		p = x / math.tau
		up = min(max((p - .06) / .09, 0), 1) * min(max((.30 - p) / .08, 0), 1)
		up = up * up * (3 - 2 * up)
		bite = max(0, 1 - abs(p - .175) / .03)
		chews = min(max((p - .24) / .04, 0), 1) * min(max((.86 - p) / .06, 0), 1)
		jaw = chews * math.sin(math.tau * p * 16)
		return dict(rhead=(up, .02, .20, -.20), rworld=(1 - up, -.06, .42, .46), rfree=(1 - up,), hed=(6 + 5 * bite - 1.2 * jaw - 5 * chews, 3 * math.sin(x) + 5 * chews, .8 * jaw), cst=add(held['cst'], (-5 * up, 0, 0)))
	return lasting(w, 'Sit_Eat', 9.0, SITTING, more, slow=3.0, marks=[('bite', 1.55)])


def sits_up(w):
	"""And up again, over the knee: it costs him"""
	turn = dict(SITTING, hip=(0, -.06, -.70), hipr=(16, 0, 0), spn=(14, 0, 0), cst=(14, 0, 0), hed=(-2, 0, 0), rworld=(1, -.36, .02, .05), lworld=(0, .1, .38, .4), lh=(.30, .40, -.70), rf=(.10, -.20, 0), rfr=(64, 14, 0), lf=(.06, .20, 0), lfr=(0, 10, 0), rk=(0,), lk=(0,))
	push = dict(turn, hip=(0, .0, -.42), rworld=(.3, -.34, -.05, .2), rh=(.30, .30, -.80), lknee=(1, 0, -.12, .10))
	rise = dict(hip=(0, .06, -.14), hipr=(6, 0, 0), spn=(8, 0, 0), cst=(9, 0, 0), hed=(4, 0, 0), rworld=(0, -.34, 0, .3), lknee=(0, 0, -.12, .1), rf=(.06, -.10, .05), rfr=(20, 18, 0))
	return act(w, 'Sit_Up', 2.8, (.4, dict(SITTING, cst=(30, 0, 0), hed=(4, 0, 0))), (1.1, turn), (1.65, push), (2.2, rise), start=SITTING, end={}, deep=1.4)


# ---- in chains
IRONS = dict(rchest=(1, .09, .30, -.66), lchest=(1, .09, .32, -.64), rp=(1, -.7, 0), lp=(1, -.7, 0))


def chained(w):
	"""Standing, the hands bound before the body, the shoulders gone down"""
	pose = dict(IRONS, hip=(.015, -.01, -.05), hipr=(3, 0, 0), spn=(7, 0, 0), cst=(14, 0, 0), hed=(18, 6, 2), rsh=(0, -5), lsh=(0, -5))
	return lasting(w, 'Chained_Stand', 6.4, pose, lambda x, held: dict(hip=add(held['hip'], (.014 * math.sin(x), 0, 0)), hed=add(held['hed'], (3 * math.sin(x), 5 * math.sin(x), 0))), deep=1.4)


def chained_walk(w):
	"""As long a step as the irons let him"""
	return striding(w, 'Chained_Walk', 1.15, IRONS, lambda x, said: dict(hed=add(said['hed'], (15, 2 * math.sin(x), 0)), rsh=(0, -5), lsh=(0, -5)), deep=1.3, reach=.24, stand=.68, crouch=.08, bounce=.016, lift=.045, lean=17, sway=11, twist=6, arms=0, heel=12, wide=.02, hands=False)


def chains_off(w):
	"""They fall off. He looks at his hands, and rubs the one wrist with the other"""
	held = dict(IRONS, hip=(.015, -.01, -.05), hipr=(3, 0, 0), spn=(7, 0, 0), cst=(14, 0, 0), hed=(18, 6, 2), rsh=(0, -5), lsh=(0, -5))
	free = dict(rchest=(1, .28, .46, -.52), lchest=(1, .28, .48, -.50), cst=(9, 0, 0), hed=(24, 0, 0), rsh=(0, 0), lsh=(0, 0), hip=(0, 0, -.03))
	rub = dict(free, rchest=(1, -.02, .48, -.36), lchest=(1, .13, .40, -.42))
	return act(w, 'Chains_Off', 4.4, (.5, held), (.75, free), (1.5, dict(free, hed=(26, -6, 0))), (2.1, rub), (2.45, dict(rub, rchest=(1, -.02, .44, -.40))), (2.8, rub), (3.15, dict(rub, rchest=(1, -.02, .44, -.40))), (3.5, dict(rub, hed=(8, 0, 0))), start=held, end={}, marks=[('let go', .55)])


EMPTY = (crawls, startled, refugee_bundle, refugee_load, refugee_worn, walks_looking_back, into_light, sits_down, sits_at_fire, eats, sits_up, chained, chained_walk, chains_off)


def clips(person): return [] if person.player.beast else made_by(person, EMPTY + (() if person.held else ARMED))


def armed(person): return [] if person.player.beast else made_by(person, ARMED)
