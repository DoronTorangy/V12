"""Grief, surrender and fear. All of it with empty hands. What two do together is in `pairs.py`"""
import math
from motion import add
from .player import HEELS, KNEEL, LYING, ONE_KNEE, act, lasting, made_by


def bursts(x, times):
	"""Sobs: a few quick ones, a breath, a few more. `times` go into one lap"""
	return max(0, math.sin(x * times)) * max(0, math.sin(x * 2 + .5)) ** .5


# ---- on the knees
def down(w):
	"""One knee goes to the ground, then the other; the hands come to rest on the thighs"""
	half = dict(hip=(0, .02, -.30), hipr=(6, 0, 0), spn=(8, 0, 0), cst=(8, 0, 0), hed=(10, 0, 0), rkneel=(.75, 8), rfr=(60, 4, 0), lf=(.03, .16, 0), lkneel=(0, 8), lfr=(0, 8, 0),
		rh=(.30, .24, -.80), lh=(.30, .30, -.78))
	first = dict(half, hip=(0, .0, -.54), hipr=(4, -4, 0), spn=(10, 0, 0), cst=(12, 3, 0), hed=(14, 0, 0), rkneel=(1, 8), rfr=(100, 2, 0), lknee=(.6, 0, -.1, .10))
	both = dict(KNEEL, hip=(0, .0, -.60), spn=(9, 0, 0), cst=(13, 0, 0), hed=(18, 0, 0))
	return act(w, 'Kneel_Down', 2.2, (.25, dict(w.body(hip=(0, .02, -.05), cst=(3, 0, 0), hed=(8, 0, 0)), rkneel=(0, 8), lkneel=(0, 8), lf=w.base['lf'], lfr=w.base['lfr'], rfr=w.base['rfr'])),
		(.70, half), (.98, first), (1.45, both), (2.2, KNEEL), end=None, marks=[('knee', .98), ('knee', 1.42)])


def kneeling(w):
	"""On both knees, waiting"""
	return lasting(w, 'Kneel_Idle', 6.4, KNEEL, lambda x, held: dict(hed=add(held['hed'], (3 * math.sin(x), 3 * math.sin(x), 0)), hip=add(held['hip'], (.008 * math.sin(x), 0, 0))))


def up(w):
	"""A foot is set before him, a hand on that knee, and he pushes himself up"""
	foot = dict(ONE_KNEE, spn=(12, 0, 0), cst=(16, 0, 0), hed=(6, 0, 0), hip=(0, .04, -.56), lkneel=(0, 8), rkneel=(1, 8))
	push = dict(foot, hip=(0, .16, -.40), spn=(16, 0, 0), cst=(18, 0, 0), rkneel=(.75, 8), rfr=(70, 6, 0))
	rise = dict(hip=(0, .10, -.12), spn=(8, 0, 0), cst=(9, 0, 0), rkneel=(0, 8), rf=(.05, .02, .04), rfr=(20, 14, 0), lknee=(0, 0, -.1, .1), rknee=(0, 0, -.1, .1), lf=(.05, .36, 0))
	lifted = dict(KNEEL, hip=(.03, .0, -.55), lkneel=(.5, 8), lfr=(60, 6, 0), lf=(.05, .10, .14))
	return act(w, 'Kneel_Up', 2.4, (.35, lifted), (.62, foot), (.92, dict(foot, hip=(0, .08, -.57))), (1.35, push), (1.75, rise), (2.05, dict(lf=(.04, .20, .04), rf=(.05, .0, 0))), start=KNEEL, end={}, marks=[('foot', .62)])


def one_knee_down(w):
	"""Down on one knee, as before a king, or beside somebody"""
	half = dict(hip=(0, .06, -.30), hipr=(5, -5, 0), spn=(8, 0, 0), cst=(9, 0, 0), hed=(8, 0, 0), rkneel=(.75, 6), rfr=(62, 6, 0), lf=(.05, .40, 0))
	step = dict(hip=(0, .08, -.06), lf=(.05, .28, .07), cst=(4, 0, 0), rkneel=(0, 6), rfr=w.base['rfr'])
	return act(w, 'OneKnee_Down', 1.7, (.32, step), (.55, dict(step, lf=(.05, .40, 0), hip=(0, .12, -.12))), (.82, half), (1.10, dict(ONE_KNEE, hip=(0, 0, -.585), cst=(13, 4, 0))), (1.7, ONE_KNEE), end=None, marks=[('foot', .55), ('knee', 1.08)])


def one_knee(w):
	"""On one knee, an arm over the other"""
	return lasting(w, 'OneKnee_Idle', 6.4, ONE_KNEE, lambda x, held: dict(hed=add(held['hed'], (2 * math.sin(x), 5 * math.sin(x), 0))))


def one_knee_up(w):
	"""And up again"""
	push = dict(ONE_KNEE, hip=(0, .16, -.40), spn=(14, 0, 0), cst=(17, 0, 0), rkneel=(.7, 6), rfr=(66, 8, 0))
	rise = dict(hip=(0, .16, -.10), spn=(6, 0, 0), cst=(8, 0, 0), rkneel=(0, 6), rf=(.05, .10, .06), rfr=(16, 14, 0), lknee=(0, 0, -.1, .1), rknee=(0, 0, -.1, .1), lf=(.05, .38, 0))
	return act(w, 'OneKnee_Up', 1.8, (.25, dict(ONE_KNEE, hip=(0, .03, -.575), cst=(15, 0, 0))), (.70, push), (1.10, rise), (1.42, dict(lf=(.04, .20, .03), rf=(.05, .02, 0))), start=ONE_KNEE, end={})


# ---- begging, breaking down
def clasped(forward=.52, up=.12): return dict(rchest=(1, .09, forward, up), lchest=(1, .07, forward + .05, up + .03), rp=(1, -.2, -.8), lp=(1, -.2, -.8))


def beg(w):
	"""On the knees, the hands wrung before the face, rocking: begins and ends as `Kneel_Idle`'s knees are"""
	pose = dict(KNEEL, rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), **clasped())
	pose.update(rp=(1, -.2, -.8), lp=(1, -.2, -.8), hed=(-14, 0, 0), spn=(9, 0, 0), cst=(13, 0, 0))
	def more(x, held):
		rock = math.sin(x * 2)
		plead = max(0, math.sin(x * 4 + .6)) ** 2
		return dict(hip=add(held['hip'], (0, .030 * rock, -.012 * rock)), spn=add(held['spn'], (4 * rock, 0, 0)), hed=add(held['hed'], (-3 * rock - 4 * plead, 5 * math.sin(x), 3 * math.sin(x))),
			**{k: (1, held[k][1], held[k][2] + .10 * plead, held[k][3] + .10 * plead) for k in ('rchest', 'lchest')})
	return lasting(w, 'Beg', 4.8, pose, more)


# folded together over the ground, the hands flat on it
FOLDED = dict(hip=(0, -.10, -.74), hipr=(28, 0, 0), spn=(24, 0, 0), cst=(22, 0, 0), hed=(30, 0, 4), rkneel=(1, 9), lkneel=(1, 9), rfr=(135, 2, 0), lfr=(135, 2, 0),
	rworld=(1, -.20, .60, .03), lworld=(1, .22, .56, .03), rp=(1, -.3, .1), lp=(1, -.3, .1))


def collapse(w):
	"""It is said, and he stands there. Then the knees give, he comes down on them, the trunk after, the hands, and the head last"""
	stunned = w.body(hip=(.01, -.05, -.02), cst=(-6, 0, 2), hed=(-7, 0, 3))
	giving = dict(hip=(.03, .04, -.26), hipr=(-7, 4, 3), spn=(3, 0, 0), cst=(2, 0, 3), hed=(10, 0, 4), rkneel=(.45, 9), lkneel=(.25, 9), rfr=(48, 8, 0), lfr=(30, 8, 0), rh=(.28, .06, -.88), lh=(.28, .02, -.88))
	landed = dict(hip=(.01, .02, -.60), hipr=(-6, 0, 0), spn=(4, 0, 0), cst=(4, 0, 0), hed=(20, 0, 4), rkneel=(1, 9), lkneel=(1, 9), rfr=(110, 2, 0), lfr=(110, 2, 0), rh=(.30, .16, -.86), lh=(.30, .16, -.86))
	hangs = dict(landed, hip=(0, -.05, -.66), hipr=(6, 0, 0), spn=(12, 0, 0), cst=(16, 0, 0), hed=(30, 0, 5), rfr=(135, 2, 0), lfr=(135, 2, 0))
	return act(w, 'Collapse', 3.6, (.45, stunned), (.85, dict(stunned, rkneel=(0, 9), lkneel=(0, 9), hed=(-2, 0, 4))), (1.18, giving), (1.42, landed), (1.62, dict(landed, hip=(0, .0, -.56), cst=(9, 0, 0))), (2.05, hangs),
		(2.55, dict(FOLDED, spn=(27, 0, 0), cst=(26, 0, 0))), (3.6, FOLDED), end=None, marks=[('knee', 1.42), ('hands', 2.5)])


def collapsed(w):
	"""Folded over the ground, sobbing"""
	def more(x, held):
		sob = bursts(x, 14)
		return dict(cst=add(held['cst'], (-5 * sob, 0, 0)), spn=add(held['spn'], (-2 * sob, 0, 0)), rsh=(0, 9 * sob), lsh=(0, 9 * sob), hed=add(held['hed'], (4 * sob, 4 * math.sin(x), 0)))
	return lasting(w, 'Collapsed', 4.8, FOLDED, more, deep=1.6)


def collapsed_up(w):
	"""He pushes himself off the ground and stays on his knees"""
	return act(w, 'Collapsed_Up', 2.4, (.5, dict(FOLDED, cst=(26, 0, 0))), (1.4, dict(HEELS, hed=(18, 0, 3))), (2.4, KNEEL), start=FOLDED, end=None)


# ---- standing
COVERED = dict(rhead=(1, .19, .52, -.02), lhead=(1, .19, .52, -.06), rp=(.8, .1, -1), lp=(.8, .1, -1), spn=(5, 0, 0), cst=(13, 0, 0), hed=(24, 0, 3), hip=(0, -.02, -.035))


def cover_face(w):
	"""Both hands go up and cover the face"""
	reach = dict(rh=(.02, .55, -.05), lh=(.02, .52, -.12), rhead=(0, .19, .8, -.1), lhead=(0, .19, .8, -.1), cst=(3, 0, 0), hed=(6, 0, 0), rp=(.8, -.1, -1), lp=(.8, -.1, -1))
	return act(w, 'Cover_Face', 1.8, (.18, dict(cst=(-2, 0, 0), hed=(-6, 0, 0))), (.52, reach), (.90, COVERED), (1.8, COVERED), end=None)


def weep(w):
	"""Standing, the face in the hands"""
	def more(x, held):
		sob = bursts(x, 14)
		return dict(cst=add(held['cst'], (4 * sob, 0, 0)), rsh=(0, 10 * sob), lsh=(0, 10 * sob), hed=add(held['hed'], (3 * sob, 0, 2 * math.sin(x))), hip=add(held['hip'], (.012 * math.sin(x), 0, -.012 * sob)))
	return lasting(w, 'Weep', 4.8, COVERED, more, deep=1.5)


def uncover_face(w):
	"""The hands are drawn down over the face, and let go"""
	drawn = dict(COVERED, rhead=(1, .19, .50, -.38), lhead=(1, .19, .50, -.42), hed=(6, 0, 0), cst=(6, 0, 0))
	return act(w, 'Uncover_Face', 1.9, (.7, drawn), (1.1, dict(drawn, rhead=(.4, .19, .5, -.5), lhead=(.4, .19, .5, -.5), hed=(2, 0, 0))), start=COVERED, end={})


def stand_over(w):
	"""Over somebody who lies there: the hands together before him, the head down"""
	pose = dict(rchest=(1, .07, .30, -.62), lchest=(1, -.02, .38, -.60), rp=(1, -.7, -.2), lp=(1, -.7, -.2), hip=(0, 0, -.02), hipr=(0, 0, 0), spn=(3, 0, 0), cst=(8, 0, 0), hed=(31, 0, 2))
	return lasting(w, 'Stand_Over', 6.4, pose, lambda x, held: dict(hed=add(held['hed'], (3 * math.sin(x), 2 * math.sin(x), 0)), hip=add(held['hip'], (.010 * math.sin(x), 0, 0))), deep=1.4)


# ---- fear
CROUCHED = dict(hip=(0, -.16, -.52), hipr=(18, 0, 0), spn=(18, 0, 0), cst=(24, 0, 0), hed=(26, 0, 0), rhead=(1, .36, .16, .46), lhead=(1, .36, .22, .42), rp=(1, .5, -.1), lp=(1, .5, -.1),
	rsh=(0, 12), lsh=(0, 12), lf=(.05, .10, 0), rf=(.06, -.16, 0), lfr=(16, 12, 0), rfr=(36, 14, 0))


def cower_down(w):
	"""Something comes at him: arms over the head, and down"""
	seen = dict(w.body(hip=(0, -.10, -.06), cst=(-8, 0, 0), hed=(-10, 0, 0)), rh=(.30, .60, .10), lh=(.30, .60, .06), rhead=(0, .36, .5, .4), lhead=(0, .36, .5, .4), rf=(.06, -.16, 0))
	return act(w, 'Cower_Down', 1.1, (.20, seen), (.62, dict(CROUCHED, hip=(0, -.14, -.57))), (1.1, CROUCHED), end=None)


def cowering(w):
	"""Small, both arms over the head, shaking, and once a look out from under them"""
	def more(x, held):
		shake = math.sin(x * 21) * (.6 + .4 * math.sin(x * 2))
		look = max(0, math.sin(x - .6)) ** 8
		return dict(hip=add(held['hip'], (.004 * shake, 0, 0)), cst=add(held['cst'], (-7 * look, 1.2 * shake, 0)), hed=add(held['hed'], (-24 * look, 1.4 * shake + 14 * look, 0)))
	return lasting(w, 'Cower_Idle', 4.0, CROUCHED, more, deep=1.6, slow=1.4)


def cower_up(w):
	"""It is over. He does not believe it yet"""
	look = dict(CROUCHED, hip=(0, -.14, -.46), rhead=(.5, .4, .4, .3), lhead=(.5, .4, .4, .3), rh=(.24, .55, -.05), lh=(.24, .5, -.1), hed=(-6, 20, 0), cst=(12, 6, 0))
	half = dict(look, hip=(0, -.06, -.16), hipr=(8, 0, 0), spn=(8, 0, 0), rhead=(0, .4, .4, .3), lhead=(0, .4, .4, .3), rh=(.22, .40, -.50), lh=(.22, .40, -.55), hed=(0, -18, 0), cst=(8, -4, 0))
	return act(w, 'Cower_Up', 2.6, (.7, look), (1.1, dict(look, hed=(-6, 24, 0))), (1.8, half), start=CROUCHED, end={})


def lies(w):
	"""Lying on the back, asleep or worn out"""
	return lasting(w, 'Lie_Idle', 6.4, dict(LYING, hed=(6, 10, 0)), lambda x, held: dict(hed=add(held['hed'], (0, 3 * math.sin(x), 0))), deep=1.6)


def lies_dead(w):
	"""Lying there, and nothing moves any more: not the chest, nothing"""
	pose = dict(LYING, hed=(4, 22, 0), rh=(.62, .02, -.70))
	clip = lasting(w, 'Lie_Dead', 1.0, pose)
	clip.fn = lambda t: pose
	return clip


WANTED = (down, kneeling, up, one_knee_down, one_knee, one_knee_up, beg, collapse, collapsed, collapsed_up, cover_face, weep, uncover_face, stand_over, cower_down, cowering, cower_up, lies, lies_dead)


def clips(person):
	return made_by(person, (cover_face, weep, uncover_face, stand_over) if person.player.beast else WANTED)
