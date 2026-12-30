"""Children, mothers, and who is with them: on the way, asleep, cold, afraid. `PAIRS` of `pairs.py` has the hands that are held"""
import math
from motion import Clip, add, gait
from .pairs import pair
from .player import LYING, act, lasting, living, made_by, striding
from .war import SITTING

pair('Lead_Child', 'Led_Child', left=.66)
pair('Lead_Child_Walk', 'Led_Child_Walk', left=.66)
pair('Hand_In_Hand_L', 'Hand_In_Hand_R', left=.64)
pair('Hand_In_Hand_L_Walk', 'Hand_In_Hand_R_Walk', left=.64)


def walks_in_line(w):
	"""One of many, behind one another: small steps, the eyes on the heels before, a hand on the shoulder or the rope before him"""
	size = w.player.size
	pose = dict(rworld=(1, -.05 * size, .46 * size, w.player.rig['chest'].z), rp=(1, -.6, -.3))
	return striding(w, 'Walk_Line', 1.1, pose, lambda x, said: dict(hed=add(said['hed'], (12, 4 * math.sin(x), 0)), rsh=(0, 2), lsh=(0, -4)), reach=.34, stand=.66, crouch=.06, bounce=.018, lift=.06, lean=8, sway=8, twist=5, arms=.08, heel=16)


# ---- a hand in a hand
def together(w, name, hand, at, look=(0, 0, 0), **steps):
	"""Standing and walking with that hand held by somebody at that side. `at`: how far aside and how high"""
	side = 1 if hand == 'l' else -1
	pose = {hand + 'world': (1, side * at[0], .03, at[1]), hand + 'p': (1, -.8, 0), hand + 'w': (0, 1, .1), hand + 'e': (0, 0, -1), hand + 'free': (0,)}
	def still(x, held):
		return dict(hip=add(held['hip'], (.012 * math.sin(x), 0, 0)), hed=add(held['hed'], (2 * math.sin(x), 5 * math.sin(x), 0)))
	stand = lasting(w, name, 6.4, dict(pose, hed=add(w.base['hed'], look)), still)
	walk = striding(w, name + '_Walk', pose=pose, more=lambda x, said: dict(hed=add(said['hed'], look)), **steps)
	return [stand, walk]


SLOW = dict(long=1.3, reach=.50, stand=.63, crouch=.045, bounce=.02, lift=.08, lean=6, sway=6, twist=5, arms=.12, heel=22)


def leads_child(w):
	"""Who is grown, with a child at the left hand"""
	return together(w, 'Lead_Child', 'l', (.30, .90), (5, 7, 0), **SLOW)


def led_child(w):
	"""The child: two steps for one, the arm up, the eyes up at who leads it now and then"""
	return together(w, 'Led_Child', 'r', (.36, .90), (-5, -8, 0), **dict(SLOW, long=.95, reach=.62, arms=.2, bounce=.03))


def hand_in_hand_left(w):
	"""Two by two: this one has the other at the left"""
	size = w.player.size
	return together(w, 'Hand_In_Hand_L', 'l', (.32 * size, w.player.rig['hips'].z - .07 * size), (4, 2, 0), **SLOW)


def hand_in_hand_right(w):
	"""And this one at the right"""
	size = w.player.size
	return together(w, 'Hand_In_Hand_R', 'r', (.32 * size, w.player.rig['hips'].z - .07 * size), (4, -2, 0), **SLOW)


# ---- asleep
def curled(w):
	"""On the right side, the knees drawn up, the hands before the face"""
	wide = abs(w.player.rig['upperarm.l'].x) + .05 * w.player.size
	down = (wide - w.player.rig['hips'].z) / w.player.rig.leg
	return dict(hip=(0, 0, down), hipr=(8, 0, -86), spn=(12, 0, 0), cst=(16, 0, 4), hed=(20, 0, -8), rleg=(1, 66, 0, 84), lleg=(1, 78, -4, 92), rh=(.0, .56, .04), lh=(-.16, .56, -.10), rp=(-.2, .3, -1), lp=(1, -.4, -.5), lids=(46, 0, 0))


def sleeps(w):
	"""Deep and slow"""
	return lasting(w, 'Sleep', 8.0, curled(w), lambda x, held: dict(hed=add(held['hed'], (2 * math.sin(x), 0, 0))), deep=2.2, slow=4.0)


def bed_pose(w): return dict(LYING, hed=(8, -20, 0), rleg=(1, 4, 5, 8), lleg=(1, 12, 6, 24), rh=(.30, .30, -.70), lh=(.36, .20, -.76), lids=(46, 0, 0))


def sleeps_in_bed(w):
	"""On the back, the head aside; as `Put_In_Bed` leaves it"""
	return lasting(w, 'Sleep_Back', 8.0, bed_pose(w), lambda x, held: dict(hed=add(held['hed'], (2 * math.sin(x), 0, 0))), deep=2.2, slow=4.0)


def wakes(w):
	"""From `Sleep`: the eyes open at something. It sits up"""
	hears = dict(curled(w), hed=(-4, 10, 6), lids=(0, 0, 0))
	sits = dict(hip=(0, -.10, -.985), hipr=(-6, 10, -4), spn=(10, 0, 0), cst=(12, -6, 0), hed=(-6, 24, 0), lf=(.08, .44, 0), rf=(.10, .34, 0), lfr=(-4, 10, 0), rfr=(0, 14, 0), lk=(.2,), rk=(.2,), rworld=(1, -.34 * w.player.size, -.10, .05), rp=(1, -.6, 0), lh=(.20, .50, -.60), lids=(0, 0, 0))
	return act(w, 'Wake', 3.2, (.5, dict(curled(w), lids=(10, 0, 0))), (.9, hears), (1.5, hears), (2.3, sits), (3.2, dict(sits, hed=(-4, -14, 0))), start=curled(w), end=None)


# ---- cold and fear
WRAPPED = dict(rchest=(1, -.30, .30, .02), lchest=(1, -.30, .38, -.10), rp=(1, -.4, -.8), lp=(1, -.4, -.8), rsh=(0, 13), lsh=(0, 13))


def trembling(x, times): return math.sin(x * times) * (.55 + .45 * math.sin(x * 3 + 1))


def shivers(w):
	"""Standing in the cold, the arms round oneself, from one foot to the other"""
	pose = dict(WRAPPED, hip=(0, 0, -.06), spn=(8, 0, 0), cst=(14, 0, 0), hed=(12, 0, 0), lf=(-.02, .04, 0), rf=(-.01, -.03, 0), lfr=(0, -4, 0), rfr=(0, 2, 0))
	def more(x, held):
		shake = trembling(x, 36)
		return dict(cst=add(held['cst'], (.8 * shake, 1.6 * shake, 0)), hed=add(held['hed'], (0, 2.0 * shake + 6 * math.sin(x), 0)), hip=add(held['hip'], (.022 * math.sin(x * 2), 0, .003 * shake)), rsh=(0, 13 + 1.5 * shake), lsh=(0, 13 - 1.5 * shake))
	return lasting(w, 'Shiver', 4.8, pose, more, deep=1.2, slow=1.6)


def shivers_sitting(w):
	"""On the ground, the knees drawn up, the arms round them, the face on them"""
	pose = dict(hip=(0, -.10, -.985), hipr=(-6, 0, 0), spn=(20, 0, 0), cst=(26, 0, 0), hed=(18, 0, 0), lf=(-.02, .30, 0), rf=(-.01, .27, 0), lfr=(0, 2, 0), rfr=(0, 4, 0), rworld=(1, .05 * w.player.size, .47 * w.player.size, .34 * w.player.size), lworld=(1, -.05 * w.player.size, .50 * w.player.size, .28 * w.player.size), rp=(1, .1, 0), lp=(1, .1, 0), rsh=(0, 8), lsh=(0, 8))
	def more(x, held):
		shake = trembling(x, 36)
		look = max(0, math.sin(x - .8)) ** 8
		return dict(cst=add(held['cst'], (-6 * look, 1.4 * shake, 0)), hed=add(held['hed'], (-24 * look, 1.8 * shake + 16 * look, 0)), hip=add(held['hip'], (.003 * shake, 0, 0)))
	return lasting(w, 'Shiver_Sit', 4.8, pose, more, deep=1.2, slow=1.6)


def warms(w):
	"""Sitting as in `Sit_Fire`: her face comes up to the warmth, her eyes half close, and for a breath she smiles. Then it is gone, and the head sinks. (For who can smile: `heads/smile.py`)"""
	if 'smile' not in w.player.rig.joints: return None
	up = dict(SITTING, cst=(17, 0, 0), spn=(15, 0, 0), hed=(-27, 0, 0), lids=(3, 0, 0))
	smiles = dict(up, cst=(16, 0, 0), hed=(-30, -3, 3), **{'smile': (-8, 0, 0), 'smile.low': (-8, 0, 0), 'lids': (20, 0, 0)})
	still = dict(smiles, hed=(-29, -4, 4), **{'smile': (-7.4, 0, 0), 'smile.low': (-7.4, 0, 0)})
	gone = dict(up, hed=(-20, -2, 1), lids=(8, 0, 0), **{'smile': (0, 0, 0), 'smile.low': (0, 0, 0)})
	return act(w, 'Sit_Warm', 5.6, (1.0, up), (2.1, smiles), (3.4, still), (4.6, gone), start=SITTING, slow=2.8, marks=[('smile', 2.1), ('smile ends', 3.4)])


def cries(w):
	"""As children cry: standing, the fists in the eyes, the whole small body in it"""
	pose = dict(rhead=(1, .21, .48, .02), lhead=(1, .21, .48, .0), rw=(-.8, -.2, .6), lw=(-.8, -.2, .6), re=(-.2, -.6, .8), le=(-.2, -.6, .8), rfree=(0,), lfree=(0,), rp=(1, .1, -.6), lp=(1, .1, -.6), cst=(8, 0, 0), hed=(12, 0, 0), hip=(0, 0, -.03), lf=(.0, .03, 0), rf=(.0, -.02, 0), lfr=(0, -8, 0), rfr=(0, -4, 0))
	def more(x, held):
		sob = max(0, math.sin(x * 12)) * max(0, math.sin(x * 2 + .5)) ** .5
		rub = math.sin(x * 8)
		return dict(rsh=(0, 11 * sob), lsh=(0, 11 * sob), cst=add(held['cst'], (-4 * sob, 0, 0)), hed=add(held['hed'], (-5 * sob, 5 * math.sin(x), 0)), hip=add(held['hip'], (.012 * math.sin(x), 0, 0)), rhead=(1, .21 + .02 * rub, .48, .02), lhead=(1, .21 - .02 * rub, .48, 0))
	return lasting(w, 'Cry', 4.8, pose, more, deep=1.8)


def runs_scared(w):
	"""Running as nobody runs who has learned it: the hands before the chest and flying, the head thrown back over the shoulder and round again. Six steps a lap"""
	lap = .56
	fn, speed = gait(w.player, lap, reach=1.05, stand=.42, crouch=.10, bounce=.045, lift=.20, lean=20, sway=9, twist=13, arms=0, wide=.04, heel=44, kick=.10, roll=5, hands=False)
	long = lap * 6
	def run(t):
		said = fn(t % lap)
		x, q = math.tau * t / lap, t / long
		look = min(max((q - .40) / .10, 0), 1) * min(max((.76 - q) / .10, 0), 1)
		look = look * look * (3 - 2 * look)
		return dict(said, rh=(.34, .56 + .20 * math.cos(x), -.18 + .16 * math.sin(x * 2)), lh=(.36, .56 - .20 * math.cos(x), -.14 - .16 * math.sin(x * 2 + 1)), rp=(1, -.4, -.2), lp=(1, -.4, -.2), hed=add(said['hed'], (-4, 62 * look, 4 * look)), cst=add(said['cst'], (0, 26 * look, 0)))
	return Clip('Run_Scared', long, living(w, run, long, 1.0, .6), True, speed=speed, wind=min(speed, 3.5))


def waves(w):
	"""The hand goes up and is waved; it does not know yet"""
	up = dict(rh=(.42, .20, .84), rp=(1, 0, 0), rw=(-.9, 0, .2), re=(0, .3, 1), rfree=(0,), cst=(-4, -4, -4), hed=(-6, 0, 4))
	side = lambda out: dict(up, rh=(.42 + out, .20, .84 - abs(out) * .3), rw=(-.9, 0, .2 - out))
	return act(w, 'Wave', 2.6, (.45, up), (.68, side(.20)), (.92, side(-.14)), (1.16, side(.20)), (1.40, side(-.14)), (1.64, side(.16)), (1.9, up))


WANTED = (walks_in_line, leads_child, led_child, hand_in_hand_left, hand_in_hand_right, sleeps, sleeps_in_bed, wakes, shivers, shivers_sitting, warms, cries, runs_scared, waves)


def clips(person):
	if person.player.beast: return []
	return made_by(person, WANTED)
