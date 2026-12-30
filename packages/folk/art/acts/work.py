"""
What is done with the hands on things: a wheel, a door, a letter, a grave. Where the thing stands is said with each, in metres before the
person (for one of the folk's own size); the thing itself is the film's
"""
import math
from motion import Clip, add, keys
from .player import KNEEL, ONE_KNEE, act, lasting, living, made_by, moved

GRIPPED = dict(rfree=(0,), lfree=(0,))


# ---- a great wheel, upright before him: its middle 1.2 high and .62 ahead, the spokes gripped .42 from it
HUB, ROUND = 1.2, .42


def on_wheel(w, angle, forward=.62):
	"""A hand on the rim, `angle` from the top, to the left"""
	size = w.player.size
	return (1, ROUND * math.sin(angle), forward * size ** .5, HUB * size + ROUND * math.cos(angle))


def wheel_pose(w, angle, body):
	"""Both hands on it, a third of the round apart from being across, and the body with them"""
	left, right = angle + 1.25, angle - 1.25
	return dict(GRIPPED, lworld=on_wheel(w, left), rworld=on_wheel(w, right), lp=(1, -.2, -.6), rp=(1, -.2, -.6), rw=(-.3, .5, .9), lw=(-.3, .5, .9), re=(-.4, 1, 0), le=(-.4, 1, 0), hed=add(w.base['hed'], (-7, 0, 0)), lf=(.10, .10, 0), rf=(.12, -.14, 0), rfr=(6, 22, 0), **body)


def leaned(turn, low):
	"""How far into it the body is"""
	return dict(hip=(.05 * turn, .02, -.08 - .06 * low), hipr=(8, 6 * turn, 3 * turn), spn=(8, 6 * turn, 5 * turn), cst=(10 + 5 * low, 9 * turn, 7 * turn))


def wheel_hand(w, p, side):
	"""Where a hand is, `p` of a lap on: it rides a spoke down, lets go, and reaches up for the next"""
	p %= 1.0
	if p < .62: return on_wheel(w, side * 1.35 - .60 + 1.2 * p / .62)
	q = (p - .62) / .38
	ease = q * q * (3 - 2 * q)
	off = math.sin(math.pi * q)
	_, x, y, z = on_wheel(w, side * 1.35 + .60 - 1.2 * ease)
	return (1, x, y - .13 * off, z + .02 * off)


def wheel_lap(w, x):
	"""The whole of him, `x` round the lap"""
	p = x / math.tau
	pull = math.sin(x * 2 - .5)
	sway = math.sin(x - .6)
	return dict(wheel_pose(w, 0, leaned(.45 * sway, .5 + .4 * pull)), lworld=wheel_hand(w, p, 1), rworld=wheel_hand(w, p + .5, -1), hed=(-7 - 3 * pull, -4 * sway, 0))


def wheel_starts(w):
	"""It is stuck. He hangs his weight on it: once, twice; and it goes"""
	on = wheel_pose(w, -.35, leaned(-.4, .1))
	pull = wheel_pose(w, -.28, leaned(.6, .8))
	slack = wheel_pose(w, -.33, leaned(-.2, .3))
	harder = wheel_pose(w, -.24, leaned(1.0, 1.3))
	goes = wheel_pose(w, .35, leaned(.9, .9))
	return act(w, 'Wheel_Start', 4.4, (.7, on), (1.0, on), (1.5, pull), (1.9, slack), (2.5, harder), (3.0, dict(harder, hed=(8, 0, 6))), (3.7, goes), (4.4, wheel_lap(w, 0)), end=None, marks=[('grip', .7), ('turn', 3.05)])


def wheel_turns(w):
	"""Hand over hand. One lap is a sixth of the wheel for each hand"""
	return lasting(w, 'Wheel_Turn', 2.4, wheel_pose(w, 0, leaned(0, .5)), lambda x, held: wheel_lap(w, x), deep=1.5, slow=2.4)


def door(w):
	"""A heavy door, .85 ahead: both hands flat against it, the shoulder after them; it gives a hand's breadth, and then all at once. He ends a step
	further on (.45 legs)"""
	size = w.player.size
	high = w.player.rig['chest'].z
	def hands(forward, up=0): return dict(rworld=(1, -.20 * size, forward * size, high + up), lworld=(1, .20 * size, forward * size, high + .06 + up))
	flat = dict(GRIPPED, rw=(-.7, 0, .7), lw=(-.7, 0, .7), re=(0, .5, .9), le=(0, .5, .9), rp=(1, -.5, -.4), lp=(1, -.5, -.4))
	on = dict(flat, **hands(.74), hip=(0, .16, -.06), hipr=(6, 0, 0), spn=(5, 0, 0), cst=(6, 0, 0), hed=(0, 0, 0))
	set_ = dict(flat, **hands(.76, -.10), hip=(0, -.02, -.20), hipr=(21, 0, 0), spn=(9, 0, 0), cst=(8, 0, 0), hed=(14, 0, 0), lf=(.05, .10, 0), rf=(.08, -.52, 0), rfr=(30, 16, 0))
	strain = dict(set_, **hands(.78, -.10), hip=(0, .05, -.22), hipr=(25, 0, 0), hed=(30, 0, 5), rfr=(38, 16, 0))
	gives = dict(set_, **hands(1.22, -.04), hip=(0, .38, -.16), hipr=(20, 0, 0), spn=(10, 0, 0), hed=(6, 0, 0), rf=(.08, -.02, .05), rfr=(20, 16, 0), lf=(.05, .10, 0))
	stops = dict(flat, rworld=(0, -.2, .9, high), lworld=(0, .2, .9, high), rh=(.30, .40, -.66), lh=(.30, .40, -.66), hip=(0, .50, -.08), hipr=(8, 0, 0), spn=(6, 0, 0), cst=(8, 0, 0), hed=(-4, 0, 0), rf=(.05, .62, 0), rfr=(0, 18, 0), lf=(.05, .12, 0), lfr=(18, 8, 0))
	last = moved({}, 0, .45)
	return act(w, 'Push_Door', 4.6, (.6, on), (1.1, set_), (1.7, strain), (2.0, dict(set_, **hands(.77, -.10))), (2.6, dict(strain, **hands(.84, -.10))), (3.05, gives), (3.45, stops), (3.9, dict(stops, rfree=(1,), lfree=(1,), lf=(.05, .30, .05), lfr=(8, 8, 0), hip=(0, .48, -.05), rf=(.05, .50, 0))), end=last, marks=[('push', 1.2), ('gives', 2.75), ('foot', 3.4)])


def lever(w):
	"""A lever as long as an arm, its foot on the ground .55 ahead, standing up; it is pulled over towards him"""
	size = w.player.size
	def hands(forward, up): return dict(rworld=(1, -.05, forward * size, up * size), lworld=(1, .05, (forward - .01) * size, (up - .13) * size))
	grip = dict(GRIPPED, rw=(0, .1, 1), lw=(0, .1, 1), re=(-.6, 1, 0), le=(-.6, 1, 0), rp=(1, -.4, -.4), lp=(1, -.4, -.4))
	on = dict(grip, **hands(.62, 1.28), hip=(0, .06, -.05), cst=(5, 0, 0), hed=(3, 0, 0), lf=(.06, .14, 0), rf=(.06, -.14, 0))
	hang = dict(on, **hands(.56, 1.26), hip=(0, -.18, -.12), hipr=(-10, 0, 0), spn=(4, 0, 0), cst=(2, 0, 0), hed=(12, 0, 4), lfr=(-6, 8, 0))
	over = dict(on, **hands(.34, .92), hip=(0, -.24, -.26), hipr=(-6, 0, 0), spn=(10, 0, 0), cst=(12, 0, 0), hed=(4, 0, 0), rw=(0, -.7, .7), lw=(0, -.7, .7), rf=(.08, -.36, 0), rfr=(8, 22, 0))
	return act(w, 'Pull_Lever', 3.6, (.6, on), (.9, on), (1.4, hang), (1.75, dict(hang, hed=(16, 0, 6), hip=(0, -.16, -.10))), (2.1, over), (2.6, over), (3.1, dict(rworld=(0, 0, .4, 1), lworld=(0, 0, .4, 1), rfree=(1,), lfree=(1,), lf=(.03, .08, 0), rf=(.05, -.16, .03), hip=(0, -.05, -.06))), marks=[('grip', .6), ('gives', 1.85), ('stop', 2.1)])


# ---- small things on the ground, on one knee before them (`OneKnee_Idle`)
def lights_fire(w):
	"""On one knee. The right hand is held flat over the wood, .55 ahead: nothing; it trembles; and the fire comes up into it. The hand stays longer than it
	should. (Coldforge's people make fire so.)"""
	over = dict(ONE_KNEE, rknee=(0, .04, -.17, .11), rworld=(1, -.02, .56, .46), rw=(-1, .1, 0), re=(0, 1, -.1), rfree=(0,), rp=(1, -.2, 0), hipr=(8, -4, 0), spn=(9, 2, 0), cst=(13, 8, 0), hed=(14, -6, 0))
	low = dict(over, rworld=(1, -.02, .58, .32), hipr=(12, -4, 0), spn=(12, 2, 0), cst=(17, 9, 0), hed=(12, -8, 0))
	shakes = [(1.5 + .11 * i, dict(low, rworld=(1, -.02 + .010 * (-1) ** i, .58, .32 + .006 * (-1) ** (i // 2)))) for i in range(6)]
	lit = dict(over, rworld=(1, -.02, .56, .50), hed=(4, -8, 0), cst=(8, 7, 0))
	stay = dict(lit, rworld=(1, -.02, .56, .47), hed=(8, -8, 0))
	return act(w, 'Light_Fire', 5.0, (.8, over), (1.35, low), *shakes, (2.3, lit), (2.9, stay), (3.8, stay), (4.3, dict(rworld=(1, -.10, .36, .62), hed=(16, -4, 0), cst=(10, 5, 0))), start=ONE_KNEE, marks=[('light', 2.15)])


def over_ash(w):
	"""On one knee, the hand turned over the ashes, feeling for what is left of the warmth; then the fingers are rubbed together. Goes on and on"""
	pose = dict(ONE_KNEE, rknee=(0, .04, -.17, .11), rworld=(1, -.02, .54, .34), rw=(-1, .1, 0), re=(0, 1, -.1), rfree=(0,), rp=(1, -.2, 0), hipr=(10, -4, 0), spn=(11, 2, 0), cst=(15, 8, 0), hed=(18, -8, 0))
	return lasting(w, 'Hand_Over_Ash', 6.0, pose, lambda x, held: dict(rworld=(1, -.02 + .09 * math.sin(x), .54 + .05 * math.cos(x) - .05, .34 + .02 * math.sin(x * 2)), hed=add(held['hed'], (2 * math.sin(x), 3 * math.sin(x), 0))), deep=1.2)


def picks_up(w):
	"""Something small from the ground, .5 ahead: a shoe. It is looked at, and kept (the hand ends before the chest: `Holds_Small`)"""
	down = dict(hip=(0, -.12, -.42), hipr=(26, 0, 0), spn=(20, 0, 0), cst=(22, 8, 0), hed=(6, -4, 0), rworld=(1, -.06, .50, .06), rp=(1, -.2, 0), lknee=(1, -.02, -.10, .10), lf=(.05, .16, 0), rf=(.06, -.20, 0), rfr=(34, 18, 0))
	return act(w, 'Pick_Up', 3.4, (.5, dict(hed=(20, 0, 0), cst=(8, 0, 0), hip=(0, 0, -.04))), (1.3, down), (1.6, down), (2.5, dict(holds_small_pose(w), lknee=(0, 0, -.1, .1), lf=(.05, .10, .0), rf=(.06, -.14, 0), rfr=(10, 18, 0))), (3.4, holds_small_pose(w)), end=None, marks=[('take', 1.45)])


def holds_small_pose(w):
	return dict(rchest=(1, -.10, .52, -.26), lchest=(1, -.04, .46, -.34), rw=(.9, 0, .4), re=(-.3, 1, .1), lw=(.9, 0, .4), le=(-.3, 1, .1), rfree=(0,), lfree=(0,), rp=(1, -.7, -.3), lp=(1, -.7, -.3), hed=(23, -3, 0), cst=(8, 0, 0), spn=(3, 0, 0), hip=(0, 0, -.025), hipr=(1, -4, 0))


def holds_small(w):
	"""It lies in both hands, and he looks at it"""
	def more(x, held):
		turn = math.sin(x)
		return dict(rchest=(1, -.10, .52 + .01 * turn, -.26 + .015 * turn), hed=add(held['hed'], (2 * turn, 2 * math.sin(x * 2), 2 * turn)))
	return lasting(w, 'Holds_Small', 6.4, holds_small_pose(w), more, deep=1.3)


def sets_down(w):
	"""It is put down, .5 ahead, as if it could break; and the hand stays on it"""
	down = dict(hip=(0, -.12, -.44), hipr=(26, 0, 0), spn=(20, 0, 0), cst=(24, 8, 0), hed=(10, -4, 0), rchest=(0, -.1, .5, -.3), lchest=(0, 0, .46, -.34), rworld=(1, -.06, .50, .07), rp=(1, -.2, 0), lknee=(1, -.02, -.10, .10), lf=(.05, .16, 0), rf=(.06, -.20, 0), rfr=(34, 18, 0), rfree=(1,), lfree=(1,))
	return act(w, 'Set_Down', 4.0, (1.5, down), (2.5, dict(down, hed=(18, -4, 0))), (3.3, dict(rworld=(0, -.06, .5, .1), lknee=(0, 0, -.1, .1), hip=(0, -.03, -.10), hipr=(8, 0, 0), spn=(8, 0, 0), cst=(10, 0, 0), hed=(18, 0, 0), rfr=(8, 20, 0))), start=holds_small_pose(w), end={}, marks=[('down', 1.5)])


# ---- a letter
def letter_pose(w):
	"""Held in both hands before the face"""
	return dict(rchest=(1, -.02, .56, -.02), lchest=(1, .0, .56, -.02), rw=(.2, -.3, 1), lw=(.2, -.3, 1), re=(-.5, 1, .3), le=(-.5, 1, .3), rfree=(0,), lfree=(0,), rp=(1, -.7, -.5), lp=(1, -.7, -.5), hed=(17, 0, 0), cst=(5, 0, 0), spn=(2, 0, 0))


def reads(w):
	"""The eyes go along the lines, the head a little with them"""
	def more(x, held):
		line = (x / math.tau * 5) % 1
		along = 4 - 8 * line if line < .85 else -4 + 8 * (line - .85) / .15
		return dict(hed=add(held['hed'], (2.5 * (x / math.tau if x / math.tau < .9 else (1 - x / math.tau) * 9), along * .55, 0)))
	return lasting(w, 'Read_Letter', 6.4, letter_pose(w), more)


def drops_letter(w):
	"""He has read it. The hands do not know any more that they hold it"""
	held = letter_pose(w)
	sinks = dict(held, rchest=(1, .02, .50, -.30), lchest=(1, .04, .50, -.30), hed=(6, 0, 0), cst=(3, 0, 0))
	loose = dict(rchest=(0, .02, .5, -.3), lchest=(0, .04, .5, -.3), rfree=(1,), lfree=(1,), rh=(.18, .16, -.90), lh=(.18, .18, -.90), hed=(2, 6, 4), cst=(8, 0, 0), spn=(5, 0, 0), hip=(0, -.03, -.03))
	return act(w, 'Drop_Letter', 4.2, (.8, dict(held, hed=(22, 0, 0))), (1.5, sinks), (2.1, sinks), (2.6, loose), (3.6, dict(loose, hed=(18, 4, 4))), start=held, end=dict(hed=(18, 4, 4), cst=(8, 0, 0), spn=(5, 0, 0)), marks=[('let go', 2.25)])


# ---- a stone, a face
def presses_stone(w):
	"""The hand is laid on a stone (.72 ahead, at the height of the chest) and pressed there: a vow, a name, a door. Lightning may come when it lies"""
	size = w.player.size
	high = w.player.rig['chest'].z + .08
	flat = dict(rw=(-.6, .1, .8), re=(0, .5, .9), rfree=(0,), rp=(1, -.3, -.6))
	on = dict(flat, rworld=(1, -.10, .64 * size, high), hip=(0, .06, -.03), spn=(3, 4, 0), cst=(5, 9, 0), hed=(6, -10, 0))
	pressed = dict(on, hip=(0, .10, -.05), hipr=(4, 3, 0), spn=(5, 4, 0), cst=(8, 10, 0), hed=(20, -8, 0))
	return act(w, 'Press_Stone', 4.6, (.4, dict(rh=(.28, .30, -.60), hed=(4, 0, 0))), (.95, dict(flat, rworld=(1, -.10, .50 * size, high), cst=(2, 4, 0))), (1.3, on), (1.8, pressed), (3.2, pressed), (3.8, dict(rworld=(0, -.1, .4, high), rh=(.24, .46, -.50), rfree=(1,), hed=(8, 0, 0))), marks=[('touch', 1.28), ('press', 1.8), ('let go', 3.4)])


# ---- digging
def digs_hands(w):
	"""On the knees, with bare hands, the one and the other, .5 ahead. A lap is one pull of each"""
	pose = dict(KNEEL, rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), hip=(0, -.08, -.66), hipr=(24, 0, 0), spn=(20, 0, 0), cst=(20, 0, 0), hed=(4, 0, 0), rp=(1, -.3, 0), lp=(1, -.3, 0))
	def hand(p, side):
		p %= 1.0
		if p < .5:
			q = p / .5
			return (1, side * .10, .72 - .30 * q, .05 - .03 * math.sin(math.pi * q))
		q = (p - .5) / .5
		ease = q * q * (3 - 2 * q)
		return (1, side * (.10 + .10 * math.sin(math.pi * q)), .42 + .30 * ease, .05 + .16 * math.sin(math.pi * q))
	def more(x, held):
		p = x / math.tau
		return dict(rworld=hand(p, -1), lworld=hand(p + .5, 1), cst=add(held['cst'], (2 * math.sin(x * 2), 10 * math.cos(x), 0)), hed=add(held['hed'], (0, -7 * math.cos(x), 0)), hip=add(held['hip'], (0, .015 * math.sin(x * 2), 0)))
	return lasting(w, 'Dig_Hands', 1.8, pose, more, deep=1.5, slow=1.8, marks=[('scrape', .2), ('scrape', 1.1)])


def digs_spade(w):
	"""With a spade in both hands (it hangs in the right hand's slot, its blade along the thumb's back end): in, a foot on it, up, and over the shoulder to the
	left"""
	def spade(right, left, thumb): return dict(GRIPPED, rworld=(1, *right), lworld=(1, *left), rw=thumb, lw=thumb, re=(0, 1, 0), le=(0, 1, 0), rp=(1, -.5, 0), lp=(1, -.5, 0))
	high = dict(spade((-.10, .30, 1.10), (.06, .46, .74), (-.3, -.35, 1)), hip=(0, 0, -.08), hipr=(8, 0, 0), spn=(8, 0, 0), cst=(8, 0, 0), hed=(12, 0, 0), lf=(.06, .10, 0), rf=(.06, -.10, 0))
	into = dict(spade((-.08, .36, .96), (.04, .52, .58), (-.2, -.4, 1)), hip=(0, .04, -.20), hipr=(18, 0, 0), spn=(14, 0, 0), cst=(15, 0, 0), hed=(6, 0, 0), lf=(.06, .10, 0), rf=(.06, -.10, 0))
	tread = dict(into, rf=(-.02, .30, .14), rfr=(0, 4, 0), hip=(-.03, .08, -.16))
	deep = dict(tread, rf=(-.02, .32, .06), hip=(-.03, .10, -.22), **spade((-.08, .38, .86), (.04, .54, .48), (-.2, -.4, 1)))
	pry = dict(into, **spade((-.06, .22, .70), (.04, .52, .50), (-.1, -1, .5)), hip=(0, -.08, -.26), cst=(20, 0, 0))
	throw = dict(into, **spade((-.02, .30, .94), (.38, .46, .92), (-1, -.4, .1)), hip=(.04, -.03, -.10), hipr=(8, 14, 0), spn=(6, 12, 0), cst=(4, 20, 0), hed=(6, 8, 0))
	told = keys((0, high), (.40, into), (.75, tread), (.98, deep), (1.4, pry), (2.0, throw), (2.25, throw), loop=3.0)
	return Clip('Dig_Spade', 3.0, living(w, told, 3.0, 1.4), True, marks=[('dig', .95), ('throw', 2.05)])


def cuts_rope(w):
	"""With an axe in the right hand: over the shoulder and down on a rope .62 ahead, .85 high; once more; it parts"""
	high = dict(rh=(.26, .06, .52), rw=(.1, -.6, .8), re=(0, 1, .4), rfree=(0,), rp=(1, -.3, 0), hip=(0, -.05, -.02), cst=(-7, -13, 0), spn=(-2, -6, 0), hed=(12, 12, 0), lworld=(0, .10, .60, .92), lh=(.10, .60, -.46), lf=(.05, .16, 0), rf=(.07, -.16, 0))
	hit = dict(high, rh=(.02, .80, -.40), rw=(0, 1, -.1), re=(0, .1, -1), hip=(0, .07, -.12), hipr=(10, 5, 0), spn=(9, 5, 0), cst=(14, 13, 0), hed=(2, -10, 0), rfr=(18, 20, 0))
	stuck = dict(hit, rh=(.02, .78, -.38), cst=(12, 12, 0))
	return act(w, 'Cut_Rope', 3.2, (.60, high), (.74, dict(high, rh=(.26, .02, .55))), (.92, hit), (1.12, stuck), (1.60, high), (1.74, dict(high, rh=(.26, .0, .57))), (1.92, hit), (2.06, dict(hit, rh=(.0, .76, -.56), cst=(17, 14, 0))), (2.4, dict(hit, rh=(.10, .60, -.62), cst=(10, 6, 0), rfree=(1,))), marks=[('hit', .92), ('hit', 1.92), ('parts', 1.95)], hit=1.92)


# ---- putting things and people out of the way
def throws_down(w):
	"""Something is thrown on the ground before somebody's feet, 1 m ahead"""
	up = dict(rh=(.34, .24, .02), rp=(1, -.6, -.2), hip=(0, -.05, -.01), cst=(-5, -13, 0), hed=(0, 12, 0))
	down = dict(rh=(.14, .74, -.62), hip=(0, .08, -.09), hipr=(8, 4, 0), spn=(8, 4, 0), cst=(16, 13, 0), hed=(-2, -12, 0))
	after = dict(rh=(.24, .46, -.78), hip=(0, .06, -.05), cst=(8, 6, 0), spn=(4, 2, 0), hed=(-6, -8, 0))
	return act(w, 'Throw_Down', 2.4, (.45, up), (.68, down), (.92, after), (1.6, after), marks=[('let go', .64), ('lands', .85)])


def throws_at(w):
	"""Something is thrown at somebody, in fury, without aiming"""
	back = dict(rh=(.36, -.22, .22), rp=(1, -.5, 0), hip=(-.02, -.10, -.05), hipr=(-3, -10, 0), spn=(-4, -8, 0), cst=(-10, -22, 0), hed=(4, 26, 0), lh=(.10, .60, -.30), lf=(.05, .18, .04))
	out = dict(rh=(.0, .96, .16), hip=(.02, .16, -.09), hipr=(8, 8, 0), spn=(8, 8, 0), cst=(12, 22, 0), hed=(-8, -26, 0), lh=(.46, -.12, -.70), lf=(.05, .24, 0), rfr=(30, 18, 0))
	after = dict(out, rh=(-.22, .60, -.46), cst=(15, 24, 0), hip=(.02, .14, -.10))
	return act(w, 'Throw_At', 2.3, (.46, back), (.68, out), (.92, after), (1.35, dict(after, rh=(.10, .40, -.72), cst=(9, 8, 0), hed=(-6, -10, 0))), (1.8, dict(lf=(.04, .14, .03), rfr=(6, 20, 0))), marks=[('let go', .64)])


def curtain(w):
	"""A cloth that hangs in the way is put aside with the back of the hand, and he looks through"""
	high = w.player.rig['upperarm.r'].z + .06
	on = dict(rworld=(1, .12, .52, high), rw=(-.8, 0, .5), re=(0, 1, .5), rfree=(0,), rp=(1, -.2, -.6), cst=(3, 10, 0), hed=(3, -8, 0), hip=(0, .03, -.02))
	open_ = dict(on, rworld=(1, -.48, .46, high), cst=(4, -10, 0), hed=(4, 8, -5), hip=(.02, .07, -.03), spn=(5, 0, 0))
	return act(w, 'Push_Aside', 3.4, (.65, on), (1.35, open_), (2.5, dict(open_, hed=(5, 14, -6))), marks=[('touch', .65), ('open', 1.3)])


def touches_face(w):
	"""A hand on somebody's cheek, .72 ahead: of who is as tall as he. (On a child: `Touch_Child`)"""
	high = w.player.rig['head'].z + w.player.rig.headhigh * .30
	near = dict(rworld=(1, .05, .58, high), rw=(-.2, -.2, 1), re=(.3, 1, .4), rfree=(0,), rp=(1, -.4, -.7), hip=(0, .05, -.02), cst=(4, 7, 0), hed=(6, -6, 5))
	return act(w, 'Touch_Face', 3.6, (.4, dict(rh=(.22, .30, -.60))), (1.1, near), (1.9, dict(near, rworld=(1, .05, .58, high - .03), hed=(8, -6, 7))), (2.5, near), (3.0, dict(rworld=(0, .1, .4, high), rh=(.22, .36, -.60), rfree=(1,))), marks=[('touch', 1.05)])


def touches_child(w):
	"""On one knee before a child: the hand on its cheek (.68 ahead, 1.0 high)"""
	near = dict(ONE_KNEE, rknee=(0, .04, -.17, .11), rworld=(1, .05, .57, 1.0), rw=(-.2, -.2, 1), re=(.3, 1, .3), rfree=(0,), rp=(1, -.4, -.7), cst=(6, 8, 0), hed=(2, -8, 6))
	return act(w, 'Touch_Child', 3.6, (.9, near), (1.6, dict(near, rworld=(1, .05, .57, .97), hed=(4, -8, 9))), (2.4, near), start=ONE_KNEE, marks=[('touch', .88)])


WANTED = (wheel_starts, wheel_turns, door, lever, lights_fire, over_ash, picks_up, holds_small, sets_down, reads, drops_letter, presses_stone, digs_hands, digs_spade, cuts_rope, throws_down, throws_at, curtain, touches_face, touches_child)


def clips(person): return [] if person.player.beast else made_by(person, WANTED)
