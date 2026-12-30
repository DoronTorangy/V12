"""
What two do together: a clip for each, of the same length, played from the same moment. `PAIRS` says for the one who does it where the other
stands: `forward` and `left` in metres from the first, `turn` in degrees to the left of how the first faces (180: face to face), `lift` how high
the middle (the hips) of who is carried is: over the 'shoulder' or the 'hip' of who carries. All for people of the folk's own size: where both are
drawn larger, the distance grows with them
"""
import math
from motion import Clip, add
from .player import HEELS, KNEEL, LYING, ONE_KNEE, PRONE, act, lasting, living, made_by, moved, striding

UP, FORWARD = (0, 0, 1), (0, 1, 0)
PAIRS = {}


def pair(first, other, forward=0.0, left=0.0, turn=0, lift=None):
	PAIRS[first] = dict(other=other, forward=forward, left=left, turn=turn, **({'lift': lift} if lift else {}))


# ================================================================ by the collar
pair('Grab_Collar', 'Grabbed', .66, turn=180)
pair('Grab_Hold', 'Grabbed_Hold', .66, turn=180)
pair('Grab_LetGo', 'Grabbed_LetGo', .66, turn=180)


def collar(w, forward=.44, up=.0):
	"""The right hand at the other's throat, as high as one's own shoulder"""
	high = w.player.rig['upperarm.r'].z
	return dict(rworld=(1, -.03, forward * w.player.size ** .5, high + up), rp=(1, -.2, -.5), rw=(-.5, -.1, .9), re=(0, 1, .25), rfree=(0,))


def grabs_pose(w):
	return dict(collar(w, .40, .03), hip=(0, .06, -.05), hipr=(3, 8, 0), spn=(3, 6, 0), cst=(5, 14, 0), hed=(4, -20, 3), rf=(.05, .20, 0), lf=(.05, -.16, 0), lfr=(14, 14, 0), lh=(.34, .02, -.66), lp=(.8, -1, 0))


def grabs(w):
	"""The right hand shoots out and has the other by the collar, and pulls him in"""
	held = grabs_pose(w)
	back = dict(hip=(0, -.02, -.02), cst=(0, -10, 0), hed=(3, 4, 0), rh=(.35, .10, -.45), rf=(.05, -.05, 0), rp=(1, -.7, -.3))
	reach = dict(collar(w, .48), hip=(0, .10, -.05), hipr=(5, 8, 0), spn=(5, 6, 0), cst=(9, 18, 0), hed=(0, -22, 0), rf=(.05, .20, 0), lf=(.05, -.16, 0), lfr=(18, 14, 0), lh=(.36, -.05, -.62))
	pull = dict(held, **collar(w, .36, .05), hip=(0, .02, -.06), cst=(2, 12, 0), hed=(7, -18, 4))
	return act(w, 'Grab_Collar', 1.5, (.26, back), (.50, reach), (.62, reach), (.84, pull), (1.05, held), (1.5, held), end=None, marks=[('grab', .52)])


def grabbed_pose(w):
	return dict(hip=(0, .07, -.01), hipr=(-7, 0, 0), spn=(-3, 0, 0), cst=(-5, 0, 0), hed=(-8, 0, 4), rchest=(1, .02, .42, .04), lchest=(1, .02, .42, .13), rp=(1, -.2, -.6), lp=(1, -.2, -.6), lfr=(24, 10, 0), rfr=(26, 14, 0),
		lf=(.04, .06, 0), rf=(.05, -.06, 0), rsh=(0, 10), lsh=(0, 10))


def grabbed(w):
	"""Taken by the collar: struck back by it, then pulled up on the toes, both hands on the wrist that holds him"""
	held = grabbed_pose(w)
	seen = dict(hip=(0, -.05, -.02), cst=(-6, 0, 0), hed=(-5, 0, 0), rh=(.30, .35, -.60), lh=(.30, .35, -.60), rchest=(0, .02, .42, .04), lchest=(0, .02, .42, .13))
	struck = dict(held, hip=(0, -.05, -.03), hipr=(-9, 0, 0), cst=(-10, 0, 0), hed=(7, 0, -3), rchest=(.5, .02, .42, .04), lchest=(.5, .02, .42, .13), lfr=(4, 10, 0), rfr=(6, 14, 0))
	pulled = dict(held, hip=(0, .12, -.0), hed=(-14, 0, 5), cst=(-3, 0, 0))
	return act(w, 'Grabbed', 1.5, (.34, seen), (.56, struck), (.84, pulled), (1.08, held), (1.5, held), end=None)


def grab_holds(w):
	"""Held there, shaken once in a while"""
	def more(x, held):
		shake = math.sin(x * 6) * max(0, math.sin(x - .5)) ** 6
		return dict(hip=add(held['hip'], (0, .012 * shake, 0)), cst=add(held['cst'], (2 * shake, 0, 0)), hed=add(held['hed'], (2 * math.sin(x), 0, 0)))
	return lasting(w, 'Grab_Hold', 4.8, grabs_pose(w), more, deep=1.5)


def grabbed_holds(w):
	"""Held so, on the toes"""
	def more(x, held):
		shake = math.sin(x * 6 - .5) * max(0, math.sin(x - .5)) ** 6
		return dict(hip=add(held['hip'], (.006 * math.sin(x * 3), .012 * shake, 0)), cst=add(held['cst'], (-2 * shake, 0, 0)), hed=add(held['hed'], (6 * shake, 4 * math.sin(x), 0)))
	return lasting(w, 'Grabbed_Hold', 4.8, grabbed_pose(w), more, deep=1.8, slow=1.6)


def grab_ends(w):
	"""He is thrown off"""
	out = dict(collar(w, .60, -.04), hip=(0, .12, -.06), cst=(12, 18, 0), spn=(6, 6, 0), hed=(-4, -20, 0))
	after = dict(rworld=(0, -.03, .5, 1.3), rh=(.20, .60, -.30), hip=(0, .06, -.04), cst=(5, 8, 0), spn=(3, 2, 0), hed=(2, -8, 0), rfree=(1,))
	return act(w, 'Grab_LetGo', 1.6, (.22, dict(collar(w, .34, .03), cst=(0, 8, 0), hip=(0, 0, -.06))), (.42, out), (.72, after), (1.2, dict(rf=(.05, .06, .03))), start=grabs_pose(w), end={}, marks=[('let go', .42)])


def grabbed_ends(w):
	"""Thrown back: two steps to find the feet again, a hand at the throat. He ends .5 legs further back"""
	fly = dict(hip=(0, -.18, -.06), hipr=(-6, 0, 0), spn=(4, 0, 0), cst=(8, 0, 0), hed=(12, 0, 0), rchest=(0, .02, .42, .04), lchest=(0, .02, .42, .13), rh=(.60, .50, -.30), lh=(.62, .50, -.25), rf=(.08, -.30, .08), rfr=(10, 16, 0), lf=(.04, .06, 0), lfr=(-14, 10, 0))
	land = dict(fly, hip=(0, -.38, -.14), hipr=(2, 0, 0), cst=(13, 0, 0), rf=(.08, -.62, 0), rfr=(4, 16, 0), lf=(.05, -.04, .06), rh=(.55, .30, -.55), lh=(.60, .36, -.50))
	throat = moved(dict(hip=(0, -.02, -.05), hipr=(3, 0, 0), spn=(6, 0, 0), cst=(12, 0, 0), hed=(16, 0, 3), rchest=(1, -.08, .20, .28), rp=(1, 0, -.6), lh=(.26, .18, -.88), rsh=(0, 4), lsh=(0, 4), lfr=(0, 8, 0), rfr=(0, 20, 0)), 0, -.5)
	last = moved({}, 0, -.5)
	return act(w, 'Grabbed_LetGo', 2.6, (.24, grabbed_pose(w)), (.46, fly), (.74, land), (1.15, throat), (1.8, throat), start=grabbed_pose(w), end=last, marks=[('foot', .72)])


# ================================================================ shoved
pair('Shove', 'Shoved', .80, turn=180)
pair('Shove_Down', 'Shoved_Down', .80, turn=180)
pair('Move_Aside', 'Moved_Aside', .70, turn=180)


def shoves(w, name='Shove'):
	"""Both hands against the chest, the whole weight after them"""
	back = dict(hip=(0, -.06, -.06), cst=(-3, 0, 0), hed=(3, 0, 0), rh=(.12, .34, -.18), lh=(.12, .34, -.18), rw=(-.6, -.3, .7), lw=(-.6, -.3, .7), re=(0, .5, .9), le=(0, .5, .9), rfree=(0,), lfree=(0,), rp=(1, -.7, -.3), lp=(1, -.7, -.3), rf=(.05, .02, .03))
	out = dict(back, hip=(0, .20, -.10), hipr=(9, 0, 0), spn=(7, 0, 0), cst=(12, 0, 0), hed=(-16, 0, 0), rh=(.0, .90, -.06), lh=(.0, .90, -.06), rf=(.05, .30, 0), lf=(.04, -.10, 0), lfr=(24, 10, 0))
	after = dict(out, hip=(0, .16, -.07), rh=(.10, .66, -.30), lh=(.10, .66, -.30), cst=(8, 0, 0))
	return act(w, name, 1.7, (.30, back), (.50, out), (.62, out), (.90, after), (1.35, dict(rf=(.05, .10, .04), rfree=(1,), lfree=(1,), rh=(.2, .2, -.88), lh=(.2, .2, -.88))), marks=[('hit', .47)])


def shoves_down(w):
	"""The same shove, for who goes down from it"""
	return shoves(w, 'Shove_Down')


def shoved(w):
	"""He goes back three steps with the arms out, and stands: .8 legs further back"""
	hit = dict(hip=(0, -.10, -.03), hipr=(-4, 0, 0), spn=(5, 0, 0), cst=(-14, 0, 0), hed=(16, 0, 0), rh=(.45, .55, -.35), lh=(.45, .55, -.35))
	one = dict(hit, hip=(0, -.34, -.10), hipr=(-10, 8, 0), cst=(2, -6, 0), hed=(10, 0, 0), rf=(.10, -.56, 0), lfr=(-12, 8, 0), rh=(.75, .35, -.20), lh=(.70, .45, -.10))
	two = dict(one, hip=(0, -.66, -.12), hipr=(-4, -8, 0), cst=(8, 6, 0), lf=(.10, -.96, 0), lfr=(4, 14, 0), rfr=(-12, 18, 0), rh=(.70, .40, -.30), lh=(.75, .20, -.30))
	still = moved(dict(hip=(0, .02, -.08), hipr=(3, 0, 0), spn=(5, 0, 0), cst=(9, 0, 0), hed=(-8, 0, 0), rh=(.38, .28, -.76), lh=(.38, .24, -.78), rfr=(0, 20, 0), lfr=(0, 8, 0)), 0, -.80)
	return act(w, 'Shoved', 2.4, (.45, dict(hip=(0, -.02, -.03), cst=(-3, 0, 0), hed=(0, 0, 0))), (.56, hit), (.80, one), (1.12, two), (1.40, still), (1.75, still), end=moved({}, 0, -.80), marks=[('foot', .80), ('foot', 1.10)])


# sitting on the ground, propped on the hands behind
FALLEN = dict(hip=(0, -.55, -.99), hipr=(-34, 0, 0), spn=(12, 0, 0), cst=(14, 0, 0), hed=(6, 0, 0), rworld=(1, -.30, -.78, .04), lworld=(1, .32, -.80, .04), rp=(.7, -1, 0), lp=(.7, -1, 0),
	lf=(.08, .02, 0), rf=(.12, .16, 0), lfr=(-14, 14, 0), rfr=(-20, 20, 0))


def shoved_down(w):
	"""He goes over his own heels and sits in the dirt, and stays there, looking up"""
	hit = dict(hip=(0, -.10, -.03), hipr=(-4, 0, 0), spn=(5, 0, 0), cst=(-14, 0, 0), hed=(16, 0, 0), rh=(.45, .55, -.35), lh=(.45, .55, -.35), rworld=(0, -.30, -.78, .04), lworld=(0, .32, -.80, .04))
	fall = dict(hit, hip=(0, -.40, -.42), hipr=(-24, 0, 0), spn=(12, 0, 0), cst=(12, 0, 0), hed=(18, 0, 0), rf=(.10, -.10, .0), lf=(.08, .04, .10), lfr=(-20, 12, 0), rh=(.80, .0, -.40), lh=(.80, .0, -.40), rworld=(.4, -.30, -.78, .10), lworld=(.4, .32, -.80, .10))
	sits = dict(FALLEN, hipr=(-42, 0, 0), hed=(16, 0, 0), lf=(.08, .06, .08), rf=(.12, .16, .04))
	return act(w, 'Shoved_Down', 2.0, (.45, dict(hip=(0, -.02, -.03), cst=(-3, 0, 0), hed=(0, 0, 0))), (.56, hit), (.84, fall), (1.04, sits), (1.35, FALLEN), (2.0, FALLEN), end=None, marks=[('fall', 1.02)])


def sits_fallen(w):
	"""There he sits"""
	return lasting(w, 'Fallen_Idle', 4.8, FALLEN, lambda x, held: dict(hed=add(held['hed'], (2 * math.sin(x), 6 * math.sin(x), 0))), deep=1.6, slow=1.6)


def fallen_up(w):
	"""And gets up again, over one knee; where he stood when he was shoved"""
	turn = dict(FALLEN, hip=(0, -.30, -.70), hipr=(14, 0, 0), spn=(14, 0, 0), cst=(14, 0, 0), hed=(-4, 0, 0), rworld=(1, -.34, -.10, .05), lworld=(0, .3, -.5, .1), lh=(.30, .30, -.80), rf=(.10, -.34, 0), rfr=(70, 14, 0), lf=(.06, .10, 0), lfr=(0, 10, 0))
	push = dict(turn, hip=(0, -.10, -.42), rworld=(.3, -.34, -.05, .2), rh=(.30, .30, -.80), lknee=(1, 0, -.12, .10), hipr=(12, 0, 0))
	rise = dict(hip=(0, .02, -.14), hipr=(6, 0, 0), spn=(8, 0, 0), cst=(9, 0, 0), rworld=(0, -.34, 0, .3), lknee=(0, 0, -.12, .1), rf=(.06, -.12, .05), rfr=(20, 18, 0))
	return act(w, 'Fallen_Up', 2.4, (.35, dict(FALLEN, hip=(0, -.50, -.97), hipr=(-20, 0, 0), cst=(20, 0, 0))), (.95, turn), (1.40, push), (1.85, rise), start=FALLEN, end={})


def moves_aside(w):
	"""A hand on the shoulder, and he is put aside: almost gently, and there is nothing to be done against it"""
	high = w.player.rig['upperarm.r'].z
	on = dict(rworld=(1, .16, .56, high + .07), rp=(1, -.2, -.4), rw=(-1, 0, .2), re=(0, 1, -.2), rfree=(0,), hip=(0, .06, -.03), hipr=(2, 5, 0), spn=(3, 4, 0), cst=(5, 9, 0), hed=(2, -14, 4))
	put = dict(on, rworld=(1, -.40, .52, high + .05), cst=(4, -16, 0), hipr=(2, -4, 0), hed=(3, 6, 4), hip=(-.03, .07, -.04))
	return act(w, 'Move_Aside', 3.0, (.70, on), (1.0, on), (1.75, put), (2.05, put), (2.5, dict(rworld=(0, -.4, .5, high), rh=(.40, .30, -.70), rfree=(1,))), marks=[('grab', .70), ('let go', 2.1)])


def moved_aside(w):
	"""He lets it happen: a step to the side, .6 legs to his left, the eyes on the other"""
	touched = dict(hip=(0, -.02, -.02), cst=(-2, -5, 0), hed=(-3, 0, 0), lsh=(0, -4))
	goes = dict(hip=(.30, -.02, -.07), hipr=(0, -10, 4), cst=(0, -16, 3), hed=(-3, 20, -4), lf=(.62, .06, 0), rfr=(16, 20, 0), lsh=(0, -5))
	after = moved(dict(hip=(0, 0, -.03), cst=(2, 4, 0), hed=(2, 24, 0), rfr=(0, 20, 0), lsh=(0, 0), hipr=(1, -2, 0)), .60, 0)
	return act(w, 'Moved_Aside', 3.0, (.72, touched), (1.05, dict(touched, lf=(.20, .08, .05))), (1.45, goes), (1.80, dict(goes, hip=(.52, -.02, -.04), rf=(-.30, -.06, .05))), (2.1, after), (2.6, after), end=moved({}, .60, 0), marks=[('foot', 1.40), ('foot', 2.05)])


def guards(w):
	"""How a frightened man stands with what he holds held out before him"""
	b = w.base
	hands = dict(rh=(.14, .42, -.50), rpoint=(1, .03, 1, .16)) if w.full['r'] else dict(lh=(.14, .42, -.50))
	return dict(hands, hip=add(b['hip'], (0, -.05, -.10)), hipr=add(b['hipr'], (4, 0, 0)), spn=add(b['spn'], (5, 0, 0)), cst=add(b['cst'], (7, 0, 0)), hed=(-2, 0, 0), rsh=(0, 8), lsh=(0, 8), lf=(.10, .16, 0), rf=(.12, -.18, 0), rfr=(8, 24, 0))


def guard_shakes(w):
	"""With his weapon held out before him, and it shakes: he would rather be anywhere else, and he stays"""
	pose = guards(w)
	def more(x, held):
		shake = math.sin(x * 34) * (.6 + .4 * math.sin(x * 3)) + .5 * math.sin(x * 21 + 1)
		said = dict(hip=add(held['hip'], (.012 * math.sin(x), .010 * math.sin(x * 2), .002 * shake)), hed=add(held['hed'], (.4 * shake, 4 * math.sin(x), 0)), cst=add(held['cst'], (.3 * shake, .5 * shake, 0)))
		if 'rpoint' in pose: said.update(rpoint=(1, .03 + .025 * shake + .05 * math.sin(x), 1, .16 + .035 * shake - .06 * math.sin(x * 2)), rh=add(held['rh'], (.004 * shake, 0, .008 * shake)))
		return said
	return lasting(w, 'Guard_Shaking', 4.8, pose, more, deep=2.4, slow=1.2)


def gives_way(w):
	"""From `Guard_Shaking`: the hand comes on his shoulder, the weapon sinks, and he lets himself be put aside. For `Move_Aside`, in place of `Moved_Aside`"""
	b = w.base
	holds = guards(w)
	sunk = dict(rh=(.24, .26, -.74), rpoint=(1, .20, 1, -.30)) if w.full['r'] else {}
	touched = dict(holds, hed=(-6, 6, 0), hip=add(holds['hip'], (0, -.03, -.02)))
	sinks = dict(holds, **sunk, rsh=(0, 0), lsh=(0, 0), hed=(6, 10, 0))
	goes = dict(sinks, hip=(.30, -.02, -.09), hipr=(2, -10, 4), cst=(4, -14, 3), hed=(4, 18, -4), lf=(.62, .06, 0), rf=(.10, -.10, 0), rfr=(16, 20, 0))
	after = moved(dict(b, **sunk, hip=(0, 0, -.05), cst=(12, 2, 0), hed=(18, 10, 0), rsh=(0, -4), lsh=(0, -4)), .60, 0, b)
	return act(w, 'Guard_GivesWay', 3.0, (.72, touched), (1.10, sinks), (1.50, goes), (1.85, dict(goes, hip=(.52, -.02, -.06), rf=(-.30, -.06, .05))), (2.15, after), (3.0, after), start=holds, end=None, marks=[('foot', 1.45), ('foot', 2.10)])


# ================================================================ dragged
pair('Drag_Body', 'Dragged', 1.24)


def drags(w):
	"""Backwards, bent, by the wrists: a heave with every step. He goes the way his back shows"""
	size = w.player.size
	pose = dict(hipr=(24, 0, 0), spn=(16, 0, 0), cst=(17, 0, 0), hed=(-22, 0, 0), rworld=(1, -.15, .40 * size, .60), lworld=(1, .15, .40 * size, .60), rp=(1, -.4, 0), lp=(1, -.4, 0))
	clip = striding(w, 'Drag_Body', 1.6, pose, reach=.42, stand=.66, crouch=.17, bounce=.03, lift=.07, arms=0, wide=.07, heel=16, hands=False, blow=False)
	ahead, long = clip.fn, clip.long
	def back(t):
		said = ahead(long - t)
		pull = math.sin(math.tau * 2 * t / long)
		said['cst'] = add(said['cst'], (-3 * pull, 0, 0))
		return said
	clip.fn, clip.speed = back, -clip.speed
	return clip


def dragged(w):
	"""On the back, the arms over the head in somebody's grip, the heels leaving two lines"""
	size = w.player.size
	pose = dict(LYING, hip=(0, 0, -.99), hipr=(-68, 0, 0), spn=(-4, 0, 0), cst=(-5, 0, 0), hed=(-26, 14, 8), rworld=(1, -.15, -.84 * size, .60), lworld=(1, .15, -.84 * size, .60), rp=(1, .2, 0), lp=(1, .2, 0), rleg=(1, 24, 8, 4), lleg=(1, 22, 5, 7))
	def dead(t):
		pull = math.sin(math.tau * 2 * t / 1.6)
		return dict(pose, hip=(.010 * math.sin(math.tau * t / 1.6), .012 * pull, -.99), hed=(-26 + 3 * pull, 14 + 4 * math.sin(math.tau * t / 1.6), 8), cst=(-5 - 2 * pull, 0, 0))
	return Clip('Dragged', 1.6, dead, True)


# ================================================================ the stroke
pair('Execute', 'Executed', 1.05, turn=90)

BOUND = dict(KNEEL, hed=(26, 0, 0), spn=(10, 0, 0), cst=(16, 0, 0), rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), rh=(-.22, -.42, -.62), lh=(-.18, -.44, -.64), rp=(1, -.6, 0), lp=(1, -.6, 0))


def executes(w):
	"""Over the head, held there for a breath, and down on who kneels before him"""
	if 'handslot.r' not in w.held or w.free: return None
	b = w.base
	aim = dict(rh=(.10, .62, -.40), rw=(0, 1, .05), hip=(0, 0, -.03), cst=add(b['cst'], (4, 4, 0)), hed=(16, -4, 0))
	high = dict(rh=(.18, .22, .62), rw=(.1, -.55, .85), hip=(0, -.05, .0), hipr=(-3, -6, 0), spn=(-5, -4, 0), cst=(-13, -10, 0), hed=(14, 8, 0), rf=(.10, -.18, 0), lf=(.06, .20, 0))
	down = dict(rh=(-.12, .74, -.52), rw=(-.05, 1, -.28), hip=(0, .08, -.17), hipr=(13, 4, 0), spn=(15, 4, 0), cst=(22, 8, 0), hed=(6, -8, 0), rf=(.10, -.18, 0), lf=(.06, .20, 0), rfr=(20, 18, 0))
	rest = dict(down, rh=(-.10, .72, -.56), hip=(0, .06, -.15), cst=(19, 8, 0))
	return act(w, 'Execute', 4.2, (.55, aim), (.95, aim), (1.55, high), (2.05, dict(high, rh=(.18, .18, .66), cst=(-15, -11, 0))), (2.24, down), (2.36, rest), (2.95, rest), (3.55, dict(rh=b['rh'], rw=b['rw'], hip=(0, 0, -.05), cst=add(b['cst'], (6, 0, 0)), hed=(14, 0, 0))),
		marks=[('hit', 2.18)], hit=2.18)


def waits_for_it(w):
	"""On the knees, the hands bound behind the back"""
	return lasting(w, 'Bound_Kneel', 4.8, BOUND, lambda x, held: dict(hed=add(held['hed'], (3 * math.sin(x), 2 * math.sin(x * 2), 0)), rsh=(0, 1), lsh=(0, 1)), deep=2, slow=1.6)


def executed(w):
	"""He hears it come, and stretches the neck. Then he falls as something falls that nobody holds any more"""
	calm = dict(BOUND, hed=(34, 0, 0), cst=(20, 0, 0))
	struck = dict(BOUND, hip=(0, -.02, -.62), hipr=(10, 0, 0), spn=(26, 0, 0), cst=(34, 0, 0), hed=(44, 0, 8))
	limp = dict(rh=(.30, -.30, -.70), lh=(.26, -.36, -.72), rfree=(1,), lfree=(1,))
	falls = dict(struck, **limp, hip=(0, .18, -.74), hipr=(48, 4, 0), spn=(22, 0, 0), cst=(24, 0, 4), hed=(22, 20, 8))
	lies_ = dict(hip=(.02, .34, -.99), hipr=(84, 6, 0), spn=(3, 0, 0), cst=(0, 0, 4), hed=(-4, 58, 0), rkneel=(0, 8), lkneel=(0, 8), rleg=(1, 26, 14, 40), lleg=(1, 14, 8, 22), rh=(.52, -.10, -.50), lh=(.44, -.24, -.66), rp=(1, .2, 0), lp=(1, .2, 0))
	return act(w, 'Executed', 4.2, (1.7, BOUND), (2.1, calm), (2.24, struck), (2.62, falls), (2.98, lies_), (3.12, dict(lies_, hipr=(82, 6, 0))), (3.3, lies_), (4.2, lies_), start=BOUND, end=None, deep=.4, marks=[('hit', 2.18), ('fall', 2.95)])


# ================================================================ held back
pair('Hold_Back', 'Held_Back', .36)


def holds_back(w):
	"""From behind, both arms round the chest, the heels in the ground"""
	size = w.player.size
	high = w.player.rig['chest'].z + .02
	pose = dict(rworld=(1, .07, .60 * size, high), lworld=(1, -.07, .62 * size, high + .09), rp=(1, .1, -.3), lp=(1, .1, -.3), rw=(.1, 0, 1), re=(-1, .1, 0), lw=(.1, 0, 1), le=(-1, .1, 0), rfree=(0,), lfree=(0,),
		hip=(0, -.16, -.17), hipr=(-9, 0, 0), spn=(4, 0, 0), cst=(3, 0, 0), hed=(6, 26, 8), lf=(.10, .26, 0), rf=(.12, -.18, 0), lfr=(-6, 14, 0), rfr=(0, 26, 0))
	def more(x, held):
		pull = math.sin(x * 2)
		return dict(hip=add(held['hip'], (.03 * math.sin(x), .04 * pull, -.01 * pull)), cst=add(held['cst'], (3 * pull, 4 * math.sin(x), 0)), hipr=add(held['hipr'], (2 * pull, 0, 0)))
	return lasting(w, 'Hold_Back', 3.2, pose, more, deep=1.8, slow=1.6)


def held_back(w):
	"""Towards somebody he cannot get to: the one arm stretched out, the feet slipping"""
	pose = dict(hip=(0, .10, -.10), hipr=(12, 0, 0), spn=(7, 0, 0), cst=(8, -10, 0), hed=(-16, 6, 0), rh=(.02, .94, .16), rw=(-.8, 0, .5), re=(0, 1, .1), rfree=(0,), rp=(1, -.2, -.5), lh=(.46, .52, -.42), lp=(1, -.4, -.4), lf=(.06, .12, 0), rf=(.06, -.42, 0), rfr=(38, 12, 0))
	def more(x, held):
		pull = math.sin(x * 2)
		slip = math.sin(x)
		return dict(hip=add(held['hip'], (.03 * slip, .06 * pull, -.01 * pull)), cst=add(held['cst'], (4 * pull, 8 * slip, 0)), rh=(.02 + .06 * slip, .94 + .03 * pull, .16 + .10 * pull), lh=(.46, .52 + .12 * slip, -.42 + .1 * pull),
			lf=(.06, .12 + .10 * slip, .05 * max(0, math.cos(x))), rf=(.06, -.42 - .08 * slip, .04 * max(0, -math.cos(x))), hed=add(held['hed'], (-4 * pull, 0, 0)))
	return lasting(w, 'Held_Back', 3.2, pose, more, deep=1.8, slow=1.6)


# ================================================================ the dying one
pair('Hold_Dying', 'Dying_Held', .50, -.30, -90)
pair('Hold_Dies', 'Dying_Dies', .50, -.30, -90)
pair('Hold_Dead', 'Dead_Held', .50, -.30, -90)
pair('Lay_Down', 'Laid_Down', .50, -.30, -90)
pair('Close_Eyes', 'Eyes_Closed', .50, -.30, -90)


def holds_pose(w):
	"""On the heels, the one arm under the shoulders of who lies before him, the other hand on that one's chest"""
	return dict(HEELS, rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), hip=(.03, -.14, -.76), hipr=(8, 6, 0), spn=(13, 5, -3), cst=(17, 8, -4), hed=(18, 16, -3), lworld=(1, .09, .60, .40), rworld=(1, -.04, .42, .56), rp=(1, -.3, 0), lp=(1, -.2, -.3), lkneel=(1, 18), rkneel=(1, 12))


def holds_dying(w):
	return lasting(w, 'Hold_Dying', 4.8, holds_pose(w), lambda x, held: dict(hip=add(held['hip'], (.006 * math.sin(x), 0, 0)), hed=add(held['hed'], (2 * math.sin(x), 2 * math.sin(x), 0))), deep=1.3)


def holds_dies(w):
	"""He takes the hand that comes up to his face. When it falls he does not understand it. Then he does"""
	held = holds_pose(w)
	takes = dict(held, rworld=(1, .12, .36, .86), hed=(12, 12, -4), cst=(14, 8, -4))
	shakes = dict(held, rworld=(1, .04, .42, .56), hed=(24, 20, -3), cst=(20, 8, -4), lworld=(1, .09, .57, .43))
	breaks = dict(held, hipr=(12, 6, 0), spn=(20, 5, -3), cst=(27, 10, -4), hed=(30, 14, 0), lworld=(1, .12, .55, .42))
	return act(w, 'Hold_Dies', 6.0, (.9, held), (1.6, takes), (2.9, takes), (3.3, dict(takes, rworld=(1, .06, .40, .62))), (3.75, shakes), (4.0, dict(shakes, cst=(17, 8, -4), lworld=(1, .09, .57, .41))), (4.25, shakes), (5.2, breaks), (6.0, breaks), start=held, end=None, deep=1.4)


def broken_pose(w): return dict(holds_pose(w), hipr=(12, 6, 0), spn=(20, 5, -3), cst=(27, 10, -4), hed=(30, 14, 0), lworld=(1, .12, .55, .42))


def holds_dead(w):
	"""Bent over, rocking"""
	def more(x, held):
		rock = math.sin(x * 2)
		return dict(spn=add(held['spn'], (3 * rock, 0, 0)), hip=add(held['hip'], (0, .010 * rock, 0)), rsh=(0, 5 * max(0, math.sin(x * 9)) * max(0, math.sin(x))), lsh=(0, 5 * max(0, math.sin(x * 9)) * max(0, math.sin(x))))
	return lasting(w, 'Hold_Dead', 4.8, broken_pose(w), more, deep=1.4)


CRADLED = dict(hip=(0, .0, -.99), hipr=(-52, 0, 0), spn=(5, 0, 0), cst=(5, 0, 0), hed=(-4, -26, 4), rh=(.34, .30, -.78), rp=(1, -.2, 0), lchest=(1, -.06, .30, -.30), lp=(1, 0, 0), rleg=(1, 46, 5, 10), lleg=(1, 54, 7, 26))


def dying(w):
	"""In somebody's arms: short breaths, the head turned to who holds him"""
	return lasting(w, 'Dying_Held', 4.8, CRADLED, lambda x, held: dict(hed=add(held['hed'], (3 * math.sin(x * 3), 3 * math.sin(x), 0)), rleg=(1, 46 + 2 * math.sin(x), 5, 10 + 3 * math.sin(x))), deep=1.9, slow=1.2)


def dies(w):
	"""The last words: the head comes up, the hand goes to the other's face. Then both fall"""
	up = dict(CRADLED, cst=(12, -6, 0), hed=(8, -34, 4), lchest=(0, -.06, .30, -.30), lh=(-.34, .66, .30), lp=(1, .2, -.4))
	again = dict(up, cst=(14, -7, 0), hed=(11, -36, 4), lh=(-.36, .68, .34))
	gone = dict(CRADLED, cst=(0, 0, 0), spn=(2, 0, 0), hed=(-24, -22, 10), lchest=(0, -.06, .30, -.30), lh=(.42, .16, -.80), lp=(1, 0, 0), lids=(26, 0, 0))
	return act(w, 'Dying_Dies', 6.0, (.5, dict(CRADLED, hed=(0, -28, 4))), (1.45, up), (2.3, again), (2.8, up), (3.35, gone), (3.55, dict(gone, hed=(-21, -21, 10))), (3.8, gone), (6.0, gone), start=CRADLED, end=None, deep=.7, slow=1.5, marks=[('dies', 3.3)])


DEAD_HELD = dict(CRADLED, cst=(0, 0, 0), spn=(2, 0, 0), hed=(-24, -22, 10), lchest=(0, -.06, .30, -.30), lh=(.42, .16, -.80), lp=(1, 0, 0), lids=(26, 0, 0))


def dead_held(w):
	"""Nothing in him moves but what the other moves"""
	def still(t):
		rock = math.sin(math.tau * 2 * t / 4.8)
		return dict(DEAD_HELD, hed=(-24 + 2 * rock, -22, 10), cst=(rock, 0, 0))
	return Clip('Dead_Held', 4.8, still, True)


LAID = dict(LYING, hed=(2, -12, 0), lh=(.42, .02, -.82), rh=(.38, -.02, -.84), lids=(26, 0, 0), rleg=(1, 2, 7, 4), lleg=(1, 4, 6, 9))


def lays_down(w):
	"""Down to the ground, slowly, the head last; the hands stay a moment"""
	low = dict(holds_pose(w), hipr=(22, 8, 0), spn=(24, 6, -3), cst=(26, 12, -4), hed=(16, 12, 0), lworld=(1, .56, .56, .14), rworld=(1, .26, .44, .28))
	stay = dict(low, cst=(24, 12, -4), rworld=(1, .22, .46, .27))
	return act(w, 'Lay_Down', 4.2, (.6, dict(broken_pose(w), cst=(22, 10, -4))), (2.0, low), (2.7, stay), (3.4, dict(HEELS, rworld=(0, .2, .45, .3), lworld=(0, .5, .5, .2), cst=(14, 4, 0), hed=(24, 10, 0))), (4.2, dict(HEELS, hed=(22, 10, 0))), start=broken_pose(w), end=None, marks=[('down', 2.0)])


def laid_down(w):
	"""He is let down to the ground, and stays as he is laid"""
	half = dict(LAID, hipr=(-72, 0, 0), hed=(-20, -18, 6), rleg=(1, 22, 6, 8), lleg=(1, 26, 6, 18), spn=(1, 0, 0), cst=(0, 0, 0))
	clip = act(w, 'Laid_Down', 4.2, (.6, DEAD_HELD), (1.4, half), (2.0, LAID), (4.2, LAID), start=DEAD_HELD, end=None, deep=0)
	return clip


def closes_eyes(w):
	"""A hand over the face of who lies there, from the brow down. It stays a moment"""
	size = w.player.size
	rest = dict(HEELS, hed=(22, 10, 0))
	over = dict(rest, hip=(.04, -.02, -.70), hipr=(20, 10, 0), spn=(22, 8, 0), cst=(24, 14, 0), hed=(20, 10, 0), rworld=(1, .60 * size, .52, .36), rw=(-.2, -1, .1), re=(1, .2, -.2), rfree=(0,), rp=(1, -.2, 0), rknee=(0, 0, -.17, .11))
	drawn = dict(over, rworld=(1, .50 * size, .52, .33))
	return act(w, 'Close_Eyes', 4.4, (.5, dict(rest, cst=(12, 2, 0))), (1.4, over), (1.7, over), (2.3, drawn), (2.9, drawn), (3.6, dict(rest, rworld=(0, .5, .5, .3), hed=(28, 8, 0), rfree=(1,))), (4.4, rest), start=rest, end=None, marks=[('close', 2.0)])


def eyes_closed(w):
	"""(For who has eyelids: the heroes)"""
	shut = dict(LAID, lids=(46, 0, 0))
	return act(w, 'Eyes_Closed', 4.4, (1.7, LAID), (2.3, shut), (4.4, shut), start=LAID, end=None, deep=0, loose=False)


# ---- somebody who lies on the face is turned over
pair('Turn_Body', 'Turned_Body', .50, -.30, -90)


def turns_body(w):
	"""From `Kneel_Idle`: both hands go over somebody who lies on the face, take the far shoulder and the far hip, and pull. Then he sees who it is. `Close_Eyes` goes on from it"""
	rest = dict(HEELS, hed=(22, 10, 0))
	over = dict(HEELS, hip=(.02, -.04, -.66), hipr=(24, 4, 0), spn=(22, 4, 0), cst=(20, 6, 0), hed=(8, 8, 0), lworld=(1, .24, .74, .24), rworld=(1, -.24, .70, .22), lp=(1, -.3, 0), rp=(1, -.3, 0), lfree=(0,), rfree=(0,))
	lifts = dict(over, hip=(.02, -.10, -.70), hipr=(14, 4, 0), lworld=(1, .24, .60, .50), rworld=(1, -.24, .56, .44), hed=(16, 8, 0))
	comes = dict(over, hip=(0, -.16, -.76), hipr=(8, 4, 0), spn=(16, 3, 0), cst=(16, 4, 0), lworld=(1, .24, .46, .46), rworld=(1, -.24, .44, .40), hed=(24, 10, 0))
	sees = dict(rest, cst=(4, 2, 0), hed=(14, 14, 0), lworld=(1, .22, .42, .36), rworld=(1, -.14, .36, .30), lfree=(1,), rfree=(1,))
	return act(w, 'Turn_Body', 5.0, (.80, over), (1.20, over), (1.75, lifts), (2.20, comes), (2.75, sees), (3.6, sees), (5.0, dict(rest, lworld=(0, .3, .3, .3), rworld=(0, -.2, .3, .3))), start=KNEEL, end=None, marks=[('grab', 1.0), ('down', 2.35)])


def turned_body(w):
	"""On the face, and turned over by somebody: the far side comes up, the arm falls after it, the head last. As `Laid_Down` leaves him"""
	wide = (abs(w.player.rig['upperarm.l'].x) - .04 * w.player.size) / w.player.rig.leg
	prone = dict(LAID, hipr=(-89, 0, 180), hed=(0, 62, 0), rh=(.40, -.10, -.80), lh=(.46, -.04, -.74), rleg=(1, -1, 7, 3), lleg=(1, -1, 6, 2))
	side = dict(prone, hip=(-.03, .02, -.99 + wide), hipr=(-89, 0, 88), hed=(4, 34, -14), lh=(.10, .56, -.62), lleg=(1, 14, 2, 22))
	falls = dict(LAID, hip=(0, .02, -.96), hipr=(-89, 0, 14), hed=(-4, -26, -8), lh=(.16, .30, -.80))
	return act(w, 'Turned_Body', 5.0, (1.20, prone), (1.50, dict(side, hip=(0, .02, -.99 + wide * .7), hipr=(-89, 0, 138), hed=(2, 56, -6))), (1.90, side), (2.30, falls), (2.50, dict(LAID, hed=(4, 16, 0))), (2.75, LAID), (5.0, LAID), start=prone, end=None, deep=0, loose=False, marks=[('down', 2.35)])


# ================================================================ carried
pair('Carry_Child', 'Carried_Child', .24, .10, 180, ('hip', .17))
pair('Carry_Child_Walk', 'Carried_Child_Walk', .24, .10, 180, ('hip', .17))
pair('Carry_Shoulder', 'Carried_Shoulder', .08, -.20, 180, ('shoulder', .14))
pair('Carry_Shoulder_Walk', 'Carried_Shoulder_Walk', .08, -.20, 180, ('shoulder', .14))
pair('Carry_Arms', 'Carried_Arms', .40, -.16, -90, ('hip', .16))
pair('Carry_Arms_Walk', 'Carried_Arms_Walk', .40, -.16, -90, ('hip', .16))
pair('Put_To_Bed', 'Put_In_Bed', .40, -.16, -90, ('hip', .16))
WALKING = dict(long=1.36, reach=.52, stand=.63, bounce=.018, crouch=.05, lean=3, sway=4, twist=5, lift=.09, heel=22, wide=.03)


def child_pose(w):
	"""A child on the left arm, the right hand on its back"""
	rig, size = w.player.rig, w.player.size
	hip = rig['hips'].z
	return dict(lworld=(1, .07, .34 * size, hip + .06), lp=(1, -.6, 0), lw=(.3, .1, 1), le=(-1, .3, 0), lfree=(0,), rworld=(1, .06, .44 * size, hip + .36), rp=(1, -.3, -.4), rw=(-.2, 0, 1), re=(1, .4, .2), rfree=(0,), spn=(-3, 0, 0), cst=(-3, 0, 0), hed=(7, -5, -7))


def carries(w, name, pose, sway=1.0, long=4.8):
	"""Standing with it: the weight goes from one leg to the other"""
	still = lasting(w, name, long, dict(pose, hip=(0, -.04, -.035)), lambda x, held: dict(hip=add(held['hip'], (.016 * sway * math.sin(x), 0, 0)), hed=add(held['hed'], (2 * math.sin(x), 3 * math.sin(x), 0))), deep=.8)
	walk = striding(w, name + '_Walk', pose=pose, **WALKING, hands=False)
	return [still, walk]


def carried(w, name, pose, long=4.8):
	"""And what is carried goes with it, up and down with the steps"""
	size = w.player.rig.leg
	pose = dict(pose, floor=(0,))
	still = lasting(w, name, long, pose, lambda x, held: dict(hip=add(held['hip'], (0, 0, .003 * math.sin(x)))), deep=.8)
	lap = WALKING['long']
	def walk(t):
		p = t / lap
		two = math.cos(2 * math.tau * (p - WALKING['stand'] * .24))
		return dict(pose, hip=add(pose['hip'], (0, 0, -.014 / size * two)), hed=add(pose['hed'], (2.5 * math.sin(2 * math.tau * p), 1.5 * math.sin(math.tau * p), 0)), cst=add(pose.get('cst', (0, 0, 0)), (1.5 * math.sin(2 * math.tau * p + .6), 0, 0)))
	return [still, Clip(name + '_Walk', lap, living(w, walk, lap, .5), True)]


def carries_child(w):
	"""A child on the left arm; standing, and walking"""
	return carries(w, 'Carry_Child', child_pose(w))


def carried_child(w):
	"""Astride, the arms round the neck, the head on the shoulder"""
	pose = dict(hip=(0, 0, 0), hipr=(10, 0, 0), spn=(6, 0, 0), cst=(6, 0, 0), hed=(6, -34, 16), rleg=(1, 72, 40, 66), lleg=(1, 72, 40, 66), rh=(.12, .72, .30), lh=(.10, .72, .34), rp=(1, 0, -.3), lp=(1, 0, -.3))
	return carried(w, 'Carried_Child', pose)


def carries_shoulder(w):
	"""Somebody over the right shoulder: the arm round the legs, the body bent against the weight"""
	rig, size = w.player.rig, w.player.size
	pose = dict(rworld=(1, -.16, .36 * size, rig['chest'].z - .10), rp=(1, -.4, -.3), rw=(.2, .1, 1), re=(1, .3, 0), rfree=(0,), hipr=(5, 0, 3), spn=(6, 0, 4), cst=(8, 0, 5), hed=(-8, 10, 3), rsh=(0, 6), lh=(.40, .10, -.84))
	return carries(w, 'Carry_Shoulder', pose, 1.5)


def carried_shoulder(w):
	"""Hanging over the shoulder, the arms and the head down the back"""
	pose = dict(hip=(0, 0, 0), hipr=(78, 0, 0), spn=(26, 0, 0), cst=(32, 0, 0), hed=(20, 10, 0), rleg=(1, 66, 3, 16), lleg=(1, 72, 4, 22), rhang=(1,), lhang=(1,), rh=(.1, .5, .8), lh=(.1, .5, .8), rp=(1, 0, 0), lp=(1, 0, 0), lids=(26, 0, 0))
	return carried(w, 'Carried_Shoulder', pose)


def arms_pose(w):
	"""Somebody across both arms"""
	size, hip = w.player.size, w.player.rig['hips'].z
	return dict(lworld=(1, .19, .54 * size, hip + .24), rworld=(1, -.43, .50 * size, hip + .19), lp=(1, -.6, 0), rp=(1, -.6, 0), lw=(.8, .2, .3), rw=(.8, .2, .3), le=(0, 1, .2), re=(0, 1, .2), lfree=(0,), rfree=(0,), hipr=(-3, 0, 0), spn=(-4, 0, 0), cst=(-4, 0, 0), hed=(20, 6, 0))


def carries_arms(w):
	"""Somebody across both arms, the head at the left; standing, and walking"""
	return carries(w, 'Carry_Arms', arms_pose(w))


ACROSS = dict(hip=(0, 0, 0), hipr=(-66, 0, 0), spn=(10, 0, 0), cst=(8, 0, 0), hed=(-26, -24, 8), rleg=(1, 46, 3, 66), lleg=(1, 50, 4, 74), rh=(.10, .40, -.72), lhang=(1,), lh=(.6, 0, -.6), rp=(1, 0, 0), lp=(1, 0, 0), lids=(26, 0, 0))


def carried_arms(w):
	"""Lying in both arms, the head and an arm hanging"""
	return carried(w, 'Carried_Arms', ACROSS)


def puts_to_bed(w):
	"""A child, laid into a bed that stands before him (the edge .2 in front, .45 high), and covered"""
	held, size = arms_pose(w), w.player.size
	low = dict(held, lworld=(1, .24, .52 * size, .58), rworld=(1, -.40, .50 * size, .55), hip=(0, -.10, -.30), hipr=(26, 0, 0), spn=(22, 0, 0), cst=(20, 0, 0), hed=(12, 6, 0), lf=(.04, .14, 0), rf=(.05, -.14, 0), rfr=(18, 20, 0))
	cover = dict(low, lworld=(1, -.02, .50 * size, .70), rworld=(1, -.34, .46 * size, .68))
	drawn = dict(low, lworld=(1, .20, .50 * size, .74), rworld=(1, .02, .44 * size, .74), cst=(18, 6, 0))
	stay = dict(drawn, lworld=(1, .34, .50 * size, .80), hed=(16, 12, 0))
	return act(w, 'Put_To_Bed', 6.4, (.5, dict(held, hip=(0, -.05, -.05))), (1.7, low), (2.2, low), (2.8, cover), (3.6, drawn), (4.2, stay), (5.0, stay), (5.7, dict(lworld=(0, .3, .5, .8), rworld=(0, 0, .5, .8), lfree=(1,), rfree=(1,), hip=(0, -.02, -.08), hipr=(8, 0, 0), spn=(6, 0, 0), cst=(8, 0, 0), hed=(18, 6, 0))),
		start=dict(held, hip=(0, -.04, -.035)), end={}, marks=[('down', 1.7), ('cover', 3.2)])


def put_in_bed(w):
	"""Limp with sleep, from the arms into the bed; and it goes on sleeping"""
	leg = w.player.rig.leg
	down = -(.95 + .16 - .45 - .125 * w.player.size) / leg
	bed = dict(floor=(0,), hip=(0, .06, down), hipr=(-88, 0, 0), spn=(0, 0, 0), cst=(-1, 0, 0), hed=(8, -20, 0), rleg=(1, 4, 5, 8), lleg=(1, 12, 6, 24), rh=(.30, .30, -.70), lhang=(0,), lh=(.36, .20, -.76), lids=(46, 0, 0))
	start = dict(ACROSS, floor=(0,), lids=(46, 0, 0))
	return act(w, 'Put_In_Bed', 6.4, (.5, start), (1.7, dict(bed, hipr=(-80, 0, 0))), (2.3, bed), (6.4, bed), start=start, end=None, deep=1.2)


# ================================================================ from hand to hand
pair('Hand_Over', 'Take_Over', .98, turn=180)
pair('Help_Up', 'Helped_Up', .86, turn=180)


def hands_over(w):
	"""Something is held out, and given"""
	high = w.player.rig['chest'].z - .02
	out = dict(rworld=(1, 0, .50, high), rw=(.3, .1, 1), re=(0, 1, .2), rfree=(0,), rp=(1, -.6, -.4), hip=(0, .05, -.03), spn=(4, 3, 0), cst=(6, 9, 0), hed=(6, -9, 0))
	rest = dict(rworld=(0, 0, .5, high), rfree=(1,), hip=(0, .0, -.03), spn=(1, 2, 0), cst=(3, 2, 0), hed=(5, -2, 0))
	return act(w, 'Hand_Over', 3.0, (.30, dict(cst=(1, -4, 0), rh=(.26, .24, -.78))), (.95, out), (1.55, out), (2.1, dict(rest, rh=(.18, .44, -.60))), marks=[('give', 1.30)])


def takes_over(w):
	"""The hand comes to take it, and draws it in to look at it"""
	high = w.player.rig['chest'].z - .02
	out = dict(rworld=(1, 0, .46, high - .05), rw=(1, .1, .2), re=(0, 1, .15), rfree=(0,), rp=(1, -.6, -.6), hip=(0, .04, -.03), spn=(4, 3, 0), cst=(6, 9, 0), hed=(10, -8, 0))
	own = dict(rworld=(0, 0, .5, high), rchest=(1, -.10, .42, -.25), rw=(.5, -.2, 1), re=(0, .8, .8), cst=(5, 0, 0), hed=(22, -4, 0), hip=(0, 0, -.03), spn=(3, 0, 0))
	return act(w, 'Take_Over', 3.0, (.45, dict(hed=(6, 0, 0))), (1.10, out), (1.38, out), (1.95, own), (2.45, own), marks=[('give', 1.30)])


def helps_up(w):
	"""A hand held down to who sits in the dirt, and a pull"""
	down = dict(rworld=(1, 0, .46, .78), rw=(.4, .2, 1), re=(0, 1, -.4), rfree=(0,), rp=(1, -.5, -.2), hip=(0, -.05, -.16), hipr=(16, 6, 0), spn=(12, 4, 0), cst=(14, 10, 0), hed=(-6, -12, 0), lf=(.05, .16, 0), rf=(.06, -.18, 0), lh=(.30, .20, -.82))
	pull = dict(down, rworld=(1, 0, .36, 1.0), hip=(0, -.20, -.12), hipr=(-2, 0, 0), spn=(4, 0, 0), cst=(2, -4, 0), hed=(6, 0, 0))
	near = dict(down, rworld=(1, 0, .42, 1.12), hip=(0, -.03, -.04), hipr=(2, 0, 0), spn=(2, 0, 0), cst=(4, 4, 0), hed=(4, -4, 0))
	return act(w, 'Help_Up', 3.4, (.7, down), (1.3, down), (1.85, pull), (2.35, near), (2.7, near), (3.05, dict(rworld=(0, 0, .4, 1.1), rfree=(1,))), marks=[('grab', 1.1), ('let go', 2.75)])


def helped_up(w):
	"""From `Fallen_Idle`: he looks at the hand before he takes it"""
	sees = dict(FALLEN, hed=(14, -6, 0))
	takes = dict(FALLEN, hip=(0, -.52, -.98), hipr=(-18, 0, 0), cst=(20, 8, 0), hed=(-8, 0, 0), rworld=(1, 0, .36, .74), rw=(.4, .2, 1), re=(0, 1, .4), rfree=(0,), rp=(1, -.2, -.5))
	pulled = dict(takes, hip=(0, -.10, -.42), hipr=(22, 0, 0), spn=(14, 0, 0), cst=(10, 8, 0), hed=(-14, 0, 0), rworld=(1, 0, .48, .98), lworld=(0, .3, -.4, .3), lh=(.40, .20, -.76), lf=(.06, .06, 0), rf=(.10, -.06, 0), lfr=(10, 12, 0), rfr=(20, 18, 0))
	stands = dict(hip=(0, .06, -.05), hipr=(4, 0, 0), spn=(4, 0, 0), cst=(8, 6, 0), hed=(2, 0, 0), rworld=(1, 0, .44, 1.10), lh=(.26, .16, -.88), lfr=(0, 8, 0), rfr=(0, 20, 0), rf=(.05, -.07, 0))
	return act(w, 'Helped_Up', 3.4, (.5, sees), (1.1, takes), (1.35, dict(takes, hip=(0, -.46, -.95))), (1.95, pulled), (2.4, stands), (2.7, stands), (3.05, dict(rworld=(0, 0, .4, 1.1), rfree=(1,))), start=FALLEN, end={})


# ---- out of the water
pair('Pull_Out', 'Pulled_Out', .82, turn=180)


def pulls_out(w):
	"""In the water to the waist: he reaches down for an arm, has it by the wrist, and leans back with all he weighs. The other hand goes under the arm"""
	reach = dict(rworld=(1, 0, .42, .98), rw=(.4, .2, 1), re=(0, 1, -.4), rfree=(0,), rp=(1, -.5, -.2), hip=(0, .02, -.14), hipr=(14, 6, 0), spn=(12, 4, 0), cst=(14, 12, 0), hed=(-2, -14, 0), lf=(.10, .20, 0), rf=(.12, -.22, 0), rfr=(16, 20, 0), lh=(.46, .10, -.60))
	heave = dict(reach, rworld=(1, 0, .36, 1.02), hip=(0, -.24, -.16), hipr=(-8, 0, 0), spn=(2, 0, 0), cst=(4, -8, 0), hed=(12, 4, 6), rfr=(0, 20, 0), lh=(.36, .36, -.50))
	again = dict(heave, rworld=(1, 0, .40, .98), hip=(0, -.14, -.14), hipr=(0, 0, 0))
	holds = dict(reach, rworld=(1, 0, .36, .98), lworld=(1, .26, .54, 1.12), lp=(1, -.4, -.5), lfree=(0,), hip=(0, -.06, -.08), hipr=(3, 0, 0), spn=(4, 0, 0), cst=(6, 0, 0), hed=(12, 0, 0))
	return act(w, 'Pull_Out', 4.0, (.25, dict(hed=(16, 0, 0), cst=(6, 0, 0))), (.80, reach), (1.20, reach), (1.65, heave), (1.95, again), (2.45, dict(heave, rworld=(1, 0, .36, 1.04))), (3.0, holds), (4.0, dict(holds, hed=(16, 0, -4))), end=None, marks=[('grab', 1.05), ('out', 2.45)])


def pulled_out(w):
	"""In it to the chin, one arm up and one beating; then hanging on the hand that has him, on his feet, and bent over his own breath. The water is his hip high"""
	under = dict(hip=(0, -.10, -.78), hipr=(8, 0, 0), spn=(6, 0, 0), cst=(2, 0, 0), hed=(-30, 0, 6), lf=(.14, .16, 0), rf=(.16, -.24, 0), rfr=(34, 16, 0), rworld=(1, -.06, .30, 1.12), rp=(1, -.2, -.5), rfree=(0,), rw=(.4, .2, 1), re=(0, 1, .4), lworld=(1, .46, .22, .96), lp=(1, -.6, 0), lids=(-2, 0, 0))
	beats = dict(under, hip=(.03, -.08, -.84), hed=(-36, 8, -6), lworld=(1, .40, .36, .84), rworld=(1, .02, .38, 1.04))
	held = dict(under, rworld=(1, 0, .40, .98))
	comes = dict(held, hip=(0, .04, -.46), hipr=(26, 0, 0), spn=(12, 0, 0), cst=(8, 8, 0), hed=(-20, 0, 0), rworld=(1, 0, .46, 1.02), lworld=(1, .36, .40, 1.0), rf=(.12, -.10, 0))
	slips = dict(comes, hip=(.03, .02, -.52), rworld=(1, 0, .42, .98), hed=(-6, 0, 8))
	stands = dict(comes, hip=(0, .10, -.18), hipr=(16, 0, 0), spn=(14, 0, 0), cst=(16, 0, 0), hed=(16, 0, 0), rworld=(1, 0, .46, .98), lworld=(0, .3, .4, 1.0), lh=(.26, .40, -.60), lf=(.08, .10, 0), rf=(.10, -.06, 0), rfr=(6, 18, 0), lids=(20, 0, 0))
	coughs = dict(stands, cst=(24, 0, 0), hed=(24, 0, 0))
	return act(w, 'Pulled_Out', 4.0, (.35, beats), (.70, under), (1.05, held), (1.20, held), (1.65, comes), (1.95, slips), (2.45, dict(comes, hip=(0, .08, -.26), rworld=(1, 0, .46, 1.04))), (3.0, stands), (3.2, coughs), (3.45, stands), (3.65, coughs), (4.0, stands), start=under, end=None, marks=[('grab', 1.05), ('out', 2.45)], deep=2.4)


FREE_HANDS = (grabs, grabbed, grab_holds, grabbed_holds, grab_ends, grabbed_ends, shoves, shoves_down, shoved, shoved_down, sits_fallen, fallen_up, moves_aside, moved_aside, drags, dragged, waits_for_it, executed,
	holds_back, held_back, holds_dying, holds_dies, holds_dead, dying, dies, dead_held, lays_down, laid_down, turns_body, turned_body, closes_eyes, eyes_closed, carries_child, carried_child, carries_shoulder, carried_shoulder, carries_arms, carried_arms, puts_to_bed, put_in_bed,
	hands_over, takes_over, helps_up, helped_up, pulls_out, pulled_out)


def clips(person):
	if person.player.beast: return []
	return made_by(person, FREE_HANDS)


def armed(person):
	"""What is done with what is held"""
	return [] if person.player.beast else made_by(person, (executes, guard_shakes, gives_way))
