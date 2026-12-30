"""
What the hands and the body say while somebody speaks or listens. Every one begins and ends in the person's own rest: with what is held
kept in the hand (`Talk_…`, over the `Idle_A` of the fighter), or with empty hands (`Free_…`, over `Free_Idle`). The mouth stays shut: who
speaks has it laid over by the film. All are said for the right hand; who holds something in the right one talks with the left
"""
import math
from motion import add
from .player import act, lasting, made_by

FORWARD, UP = (0, 1, 0), (0, 0, 1)


def point(w):
	"""A finger at somebody: drawn back first, thrust out, and twice pressed home"""
	drawn = dict(w.one((.34, .16, -.34), (-.2, .2, 1), (0, 1, .1), (1, -.7, -.2)), **w.body(hip=(0, -.03, -.01), cst=(1, -9, 0), hed=(0, 7, 0)))
	out = dict(w.one((.02, .97, .05), (-.25, 0, 1), FORWARD, (1, -.2, -.5)), **w.body(hip=(0, .06, -.02), spn=(4, 5, 0), cst=(6, 14, 0), hed=(2, -15, 0)))
	pressed = dict(out, **w.one((.04, .90, .10), (-.25, 0, 1), (0, 1, .15), (1, -.2, -.5)), **w.body(cst=(3, 12, 0)))
	return act(w, 'Point', 2.5, (.30, drawn), (.62, out), (.82, pressed), (1.0, out), (1.2, pressed), (1.38, out), (1.65, out), marks=[('point', .62)])


def open_hand(w):
	"""An open hand held out, the palm up: here it is, or: give it to me"""
	low = dict(w.one((.26, .40, -.50), (.9, .2, .3), (-.1, 1, .1), (.7, -.8, -.5)), **w.body(cst=(2, -4, 0)))
	out = dict(w.one((.14, .80, -.26), (1, .1, .1), (-.1, 1, .12), (.6, -.6, -.8)), **w.body(hip=(0, .04, -.01), spn=(3, 2, 0), cst=(5, 6, 2), hed=(3, -4, 5)))
	more = dict(out, **w.one((.18, .84, -.22), (1, .1, .05), (-.1, 1, .16), (.6, -.6, -.8)), **w.body(cst=(6, 7, 2), hed=(5, -4, 7)))
	return act(w, 'OpenHand', 2.6, (.38, low), (.80, out), (1.30, more), (1.75, out), marks=[('open', .80)])


def both_hands(w):
	"""Both hands out and open: what else was there to do?"""
	palm = ((1, .2, .2), (.25, 1, .15))
	near = dict({**w.two((.16, .50, -.44), *palm, (.8, -.6, -.6)), **w.one((.16, .50, -.44), *palm, (.8, -.6, -.6))}, **w.body(cst=(5, 0, 0), hed=(6, 0, 0)))
	wide = dict({**w.two((.52, .66, -.24), *palm, (.8, -.4, -.8)), **w.one((.52, .66, -.24), *palm, (.8, -.4, -.8))},
		**w.body(hip=(0, -.02, 0), spn=(-1, 0, 0), cst=(-5, 0, 0), hed=(-5, 0, 5)), rsh=(0, 9), lsh=(0, 9))
	sunk = dict({**wide, **w.two((.50, .60, -.36), *palm, (.8, -.4, -.8)), **w.one((.50, .60, -.36), *palm, (.8, -.4, -.8))}, rsh=(0, 3), lsh=(0, 3), **w.body(cst=(0, 0, 0), hed=(2, 0, 6)))
	return act(w, 'BothHands', 2.9, (.40, near), (.88, wide), (1.35, wide), (1.75, sunk), (2.05, sunk), marks=[('open', .88)])


def shake_head(w):
	"""No. The chin goes down first, the shaking dies away"""
	turned = lambda by, down=5: w.body(hed=(down, by, by * .12), cst=(2, by * .16, 0))
	return act(w, 'ShakeHead', 2.3, (.28, turned(6, 3)), (.55, turned(-21)), (.86, turned(18)), (1.16, turned(-13)), (1.45, turned(8)), (1.75, turned(-2, 6)))


def nod(w):
	"""Yes: one deep, one small"""
	bowed = lambda much: w.body(hed=(much, 0, 1), cst=(much * .22, 0, 0), spn=(much * .1, 0, 0))
	return act(w, 'Nod', 1.8, (.22, bowed(-7)), (.52, bowed(19)), (.80, bowed(4)), (1.04, bowed(11)), (1.35, bowed(1)))


def fist(w):
	"""A fist before the chest, shaken once, and brought down on nothing"""
	raised = dict(w.one((.16, .52, .02), (-.3, -.5, .8), (-.2, .4, 1), (1, -.4, -.7)), **w.body(hip=(0, -.02, .0), cst=(-5, -5, 0), hed=(-3, 4, 0)))
	tight = dict(raised, **w.one((.12, .54, .06), (-.3, -.5, .8), (-.2, .4, 1), (1, -.4, -.7)), **w.body(cst=(-6, -6, 0)))
	down = dict(w.one((.06, .66, -.30), (-.25, .1, 1), (-.1, 1, -.05), (1, -.4, -.5)), **w.body(hip=(0, .05, -.05), spn=(5, 3, 0), cst=(13, 8, 0), hed=(-7, -8, 0)))
	still = dict(down, **w.one((.07, .63, -.27), (-.25, .1, 1), (-.1, 1, 0), (1, -.4, -.5)), **w.body(cst=(11, 7, 0)))
	return act(w, 'Fist', 2.4, (.42, raised), (.62, tight), (.74, raised), (.92, tight), (1.08, down), (1.20, still), (1.65, still), marks=[('hit', 1.08)])


def lean_in(w):
	"""A step, and the face right before the other's: a threat said quietly. The last thing is a finger"""
	foot = w.hand + 'f'
	was = w.base[foot]
	up = dict({foot: add(was, (0, .16, .06))}, **w.body(hip=(0, .06, -.02), cst=(4, 0, 0)))
	# (a long blade that rests low must not go into the ground as he bends)
	blade = dict(rpoint=(1, .85, -.25, -.26)) if w.full['r'] and w.base['rw'][2] < 0 else {}
	near = dict({foot: add(was, (0, .34, 0)), **blade}, **w.body(hip=(.02, .27, -.09), hipr=(5, 4, 0), spn=(9, 2, 0), cst=(15, 4, 4), hed=(-23, -5, -5)))
	closer = dict(near, **w.body(hip=(.02, .30, -.10), spn=(10, 2, 0), cst=(18, 5, 5), hed=(-25, -6, -8)))
	jab = dict(closer, **w.one((.0, .62, -.16), (-.3, 0, 1), FORWARD, (1, -.5, -.5)))
	back = dict({foot: add(was, (0, .14, .05))}, **w.body(hip=(0, .08, -.03), cst=(5, 0, 0)))
	hand = {w.hand + 'h': w.base[w.hand + 'h']}
	return act(w, 'LeanIn', 3.4, (.28, up), (.62, near), (1.2, dict(closer, **hand)), (1.55, jab), (1.70, dict(jab, **w.one((.02, .54, -.18), (-.3, 0, 1), FORWARD, (1, -.5, -.5)))), (1.86, jab),
		(2.35, dict(closer, **hand)), (2.85, back), marks=[('foot', .60), ('point', 1.55), ('foot', 3.1)])


def wave_away(w):
	"""Enough of it: the back of the hand, across and out, and the face already turned"""
	across = dict(w.one((-.34, .52, -.18), (-.2, .3, 1), (-1, .3, 0), (1, .1, -.4)), **w.body(cst=(2, 13, 0), hed=(3, -4, 0)))
	thrown = dict(w.one((.74, .56, -.06), (-.1, .2, 1), (.9, .5, .1), (.7, -.5, -.6)), **w.body(hip=(-.02, -.03, 0), cst=(-2, -13, -2), hed=(-2, -17, -5)))
	after = dict(w.one((.66, .40, -.34), (0, .4, .9), (.8, .6, -.3), (.7, -.6, -.5)), **w.body(cst=(0, -10, -1), hed=(4, -22, -5)))
	return act(w, 'WaveAway', 2.2, (.34, across), (.62, thrown), (.92, after), (1.30, after), marks=[('sweep', .55)])


def shrug(w):
	"""How should I know?"""
	palm = ((1, .1, .1), (.35, 1, .1))
	up = dict({**w.two((.34, .50, -.48), *palm, (.9, -.4, -.7)), **w.one((.34, .50, -.48), *palm, (.9, -.4, -.7))}, **w.body(cst=(-2, 0, 0), hed=(3, 4, 10)), rsh=(0, 17), lsh=(0, 17))
	return act(w, 'Shrug', 1.9, (.20, dict(rsh=(0, -4), lsh=(0, -4), **w.body(cst=(3, 0, 0)))), (.55, up), (.95, up))


def stop(w):
	"""A palm against it: not one step more"""
	wide = dict(w.one((.20, .40, -.10), (.1, -.7, .7), (0, .5, 1), (1, -.4, -.7)), **w.body(hip=(0, -.05, -.01), cst=(-2, -6, 0)))
	out = dict(w.one((.08, .92, .10), (-.35, -.4, .8), (0, .35, 1), (1, -.2, -.6)), **w.body(hip=(0, .02, -.04), spn=(3, 4, 0), cst=(4, 10, 0), hed=(-2, -10, 0)))
	return act(w, 'Stop', 2.2, (.24, wide), (.50, out), (.62, dict(out, **w.one((.09, .88, .10), (-.35, -.4, .8), (0, .35, 1), (1, -.2, -.6)))), (1.45, out), marks=[('open', .50)])


def look_down(w):
	"""The eyes go to the ground, and it takes a while until they come up again"""
	down = w.body(hip=(.01, 0, -.012), spn=(4, 0, 0), cst=(8, 0, 1), hed=(25, 5, 3))
	lower = w.body(hip=(.01, 0, -.016), spn=(5, 0, 0), cst=(10, 0, 1), hed=(29, 9, 4))
	return act(w, 'LookDown', 3.4, (.75, down), (1.6, lower), (2.3, down), (2.9, w.body(hed=(4, 2, 1), cst=(2, 0, 0))), deep=1.5)


def look_away(w):
	"""The face goes aside, then the shoulder after it"""
	aside = w.body(hipr=(0, -4, 0), cst=(0, -9, 0), hed=(3, -34, -3))
	return act(w, 'LookAway', 2.8, (.55, w.body(cst=(0, -2, 0), hed=(6, -26, -2))), (.95, aside), (1.9, aside))


def bow(w):
	"""Polite, from the hips, a hand on the chest"""
	k = w.hand
	chest = {k + 'chest': (1, -.05, .30, -.02), k + 'p': (1, -.2, -.5)}
	low = dict(chest, **w.body(hip=(0, -.06, -.03), hipr=(13, 0, 0), spn=(10, 0, 0), cst=(12, 0, 0), hed=(12, 0, 0)))
	seen = dict(low, **w.body(hip=(0, -.06, -.03), hipr=(13, 0, 0), spn=(10, 0, 0), cst=(12, 0, 0), hed=(-14, 0, 3)))
	return act(w, 'Bow', 3.0, (.55, dict(chest, **w.body(cst=(-2, 0, 0)))), (1.15, low), (1.55, low), (1.95, seen))


def hand_on_heart(w):
	"""On my life"""
	k = w.hand
	chest = {k + 'chest': (1, -.12, .30, .0), k + 'p': (1, -.2, -.5)}
	told = dict(chest, **w.body(hip=(0, .03, 0), spn=(2, 0, 0), cst=(4, 3, 0), hed=(5, -2, 4)))
	return act(w, 'OwnBreast', 2.8, (.55, dict(chest, **w.body(cst=(-3, 0, 0), hed=(-2, 0, 0)))), (.95, told), (1.9, told))


def hand_on_weapon(w):
	"""The hand goes to what hangs at the belt, or to what is held, and stays there: said to make a point. Then it leaves it"""
	k = w.hand
	if w.full[w.other]:
		at = {k + 'chest': (1, -.22, .46, -.36), k + 'p': (1, -.4, -.5)}
	else:
		at = {k + 'h': (-.62, .22, -.80), k + 'p': (1, -.1, -.3), k + 'w': (-.2, .9, .3), k + 'e': (-.8, .2, -.5), k + 'free': (0,)}
	calm = dict(at, **w.body(hip=(0, -.02, -.02), hipr=(0, 5, 0), cst=(2, 6, 0), hed=(3, -8, 2)))
	tight = dict(at, **w.body(hip=(0, -.02, -.035), hipr=(0, 7, 0), cst=(5, 8, 0), hed=(1, -12, 3)))
	return act(w, 'HandOnWeapon', 3.0, (.60, calm), (1.0, calm), (1.25, tight), (2.1, tight), marks=[('grip', .60)])


def listen(w):
	"""Somebody else is speaking: the weight on one leg, the head a little aside, a small nod at what is true"""
	long = 6.4
	def more(x, held):
		nods = max(0, math.sin(x * 2 - .9)) ** 14
		return dict(hip=add(held['hip'], (.020 * math.sin(x), 0, -.004)), hed=add(held['hed'], (7 * nods, 2.5 * math.sin(x), 0)), hipr=add(held['hipr'], (0, 1.5 * math.sin(x), 1.2 * math.sin(x))))
	return lasting(w, 'Listen', long, w.body(cst=(2, 0, 0), hed=(3, 0, 5)), more)


# ---- turned away
def turned_pose(w):
	"""How somebody stands who has turned the back"""
	return dict(way=(178,), lway=(178,), rway=(178,), hed=add(w.base['hed'], (6, 0, 0)), cst=add(w.base['cst'], (4, 0, 0)))


def turn_back(w):
	"""He turns round, the head first, in two steps, and shows them his back"""
	l, r = w.base['lf'], w.base['rf']
	half = dict(way=(70,), lway=(120,), rway=(0,), lf=add(l, (0, 0, .07)), hed=add(w.base['hed'], (4, 24, 0)), cst=add(w.base['cst'], (3, 10, 0)))
	over = dict(way=(120,), lway=(178,), rway=(20,), lf=l, rf=r, rfr=(34, w.base['rfr'][1], 0), hed=add(w.base['hed'], (5, 18, 0)), cst=add(w.base['cst'], (4, 8, 0)))
	step = dict(way=(158,), lway=(178,), rway=(110,), rf=add(r, (0, .04, .08)), rfr=(16, w.base['rfr'][1], 0), hed=add(w.base['hed'], (6, 6, 0)))
	last = dict(turned_pose(w), lf=l, rf=r, rfr=w.base['rfr'])
	first = dict(hed=add(w.base['hed'], (4, 30, 0)), cst=add(w.base['cst'], (0, 9, 0)), way=(10,), lway=(0,), rway=(0,), lf=l, rf=r, rfr=w.base['rfr'])
	return act(w, 'TurnBack', 2.2, (.30, first), (.62, half), (.92, over), (1.24, step), (1.55, last), (2.2, last), end=None, marks=[('foot', .85), ('foot', 1.5)])


def back_turned(w):
	"""The back to them, for as long as it takes"""
	return lasting(w, 'BackTurned', 6.4, turned_pose(w), lambda x, held: dict(hed=add(held['hed'], (3 * math.sin(x), 10 * max(0, math.sin(x)) ** 5, 0))))


def turn_to(w):
	"""And round to them again: the head over the shoulder first"""
	l, r = w.base['lf'], w.base['rf']
	glance = dict(turned_pose(w), hed=add(w.base['hed'], (2, 46, 0)), cst=add(w.base['cst'], (2, 14, 0)), lf=l, rf=r)
	half = dict(way=(250,), lway=(300,), rway=(178,), lf=add(l, (0, .02, .07)), rf=r, hed=add(w.base['hed'], (2, 30, 0)), cst=add(w.base['cst'], (2, 10, 0)))
	step = dict(way=(320,), lway=(360,), rway=(280,), lf=l, rf=add(r, (0, .04, .08)), hed=add(w.base['hed'], (1, 10, 0)), cst=w.base['cst'])
	last = dict(way=(360,), lway=(360,), rway=(360,), lf=l, rf=r, hed=w.base['hed'], cst=w.base['cst'])
	return act(w, 'TurnToFace', 2.1, (.42, glance), (.86, half), (1.22, step), (1.62, last), (2.1, last), start=turned_pose(w), end=None, marks=[('foot', 1.15), ('foot', 1.58)])


# ---- arms crossed, and hands on the hips: for empty hands
def crossed_pose(w):
	"""The arms laid over each other before the chest"""
	return dict(rchest=(1, -.24, .34, -.20), lchest=(1, -.24, .44, -.12), rp=(1, .05, -.7), lp=(1, .05, -.7), hip=(.025, -.02, -.025), hipr=(0, -8, 1.5), cst=(0, 3, 0), hed=(1, 5, 3))


def cross_arms(w):
	"""The arms are crossed: say what you like"""
	open_ = dict(rchest=(.8, .10, .55, -.35), lchest=(.8, .10, .60, -.25), cst=(4, 0, 0))
	return act(w, 'CrossArms', 1.5, (.45, open_), (.95, crossed_pose(w)), (1.5, crossed_pose(w)), end=None)


def arms_crossed(w):
	"""Standing so"""
	def more(x, held): return dict(hip=add(held['hip'], (.012 * math.sin(x), 0, 0)), hed=add(held['hed'], (2 * math.sin(x * 2), 4 * math.sin(x), 0)))
	return lasting(w, 'ArmsCrossed', 6.4, crossed_pose(w), more)


def uncross_arms(w):
	"""And let go again"""
	open_ = dict(rchest=(.6, .14, .5, -.4), lchest=(.6, .14, .5, -.35), cst=(5, 0, 0))
	return act(w, 'UncrossArms', 1.3, (.40, open_), start=crossed_pose(w), end={})


def idle(w):
	"""Standing with empty hands: the weight goes from one leg to the other, the eyes go after something"""
	long = 9.6
	def more(x, held):
		aside = max(0, math.sin(x - .8)) ** 6 - max(0, math.sin(x + 2.2)) ** 8
		weight = math.sin(x)
		return dict(hip=add(held['hip'], (.022 * weight, 0, -.006 * weight * weight)), hipr=add(held['hipr'], (0, 2 * weight, 1.5 * weight)),
			spn=add(held['spn'], (0, 0, -1.4 * weight)), hed=add(held['hed'], (2 * abs(aside), 18 * aside, 0)), rh=add(held['rh'], (0, .015 * weight, 0)), lh=add(held['lh'], (0, -.015 * weight, 0)))
	return lasting(w, 'Idle', long, {}, more)


BOTH = (point, open_hand, both_hands, shake_head, nod, fist, lean_in, wave_away, shrug, stop, look_down, look_away, bow, hand_on_heart, hand_on_weapon, listen,
	turn_back, back_turned, turn_to)
EMPTY = (idle, cross_arms, arms_crossed, uncross_arms)
# what somebody can do who stands on other legs than a person's
SEATED = (point, open_hand, both_hands, shake_head, nod, fist, wave_away, shrug, stop, look_down, look_away, hand_on_heart, listen)


def clips(person):
	"""All of them, named by who talks: `Talk_…` with what is held, `Free_…` with empty hands"""
	wanted = SEATED if person.player.beast else BOTH + (EMPTY if person.free else ())
	made = made_by(person, wanted)
	for clip in made: clip.name = ('Free_' if person.free else 'Talk_') + clip.name
	return made
