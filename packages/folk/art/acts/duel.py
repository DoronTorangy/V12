"""
The duel on the hill (`apps/oathbone/design/duel.md`), told move by move on one stage (`stage.py`). Seconds are the world's: where the film
slows down, more of its own go by. East is Skarneth's side, west theirs; the camera looks north.
"""
from mathutils import Quaternion, Vector
from .player import HEELS, KNEEL, LYING, ONE_KNEE
from .stage import Stage

# how much taller than his rig he is beside the others
TALL = 1.15

# ================================================================ what a body does with a long blade
# (turns: forward, to the left, leaning left; places: outward, forward, up; `rw` is where the blade points from the fist)
HIGH = dict(rh=(.42, .02, .62), rw=(.25, -.72, .62), cst=(-8, -34, 4), spn=(-3, -10, 0), hip=(0, -.10, -.08), hipr=(-2, -16, 0), hed=(6, 34, 0), rp=(1, -.2, -.3))
OVER = dict(rh=(.10, .16, .92), rw=(.06, -.92, .30), cst=(-15, -6, 0), spn=(-7, 0, 0), hip=(0, -.10, -.05), hipr=(-5, 0, 0), hed=(12, 4, 0), rp=(1, .3, 0))
HIGH_LEFT = dict(rh=(-.42, .42, .46), rw=(-.62, -.52, .58), cst=(-5, 44, -4), spn=(-2, 12, 0), hip=(0, -.08, -.10), hipr=(0, 18, 0), hed=(4, -44, 0), rp=(1, .3, -.2))
WIDE = dict(rh=(.74, -.18, .04), rw=(.40, -.88, .14), cst=(2, -52, 0), spn=(0, -14, 0), hip=(0, -.08, -.14), hipr=(0, -24, 0), hed=(0, 56, 0), rp=(1, -.6, -.3))
WIDE_LEFT = dict(rh=(-.44, .46, -.06), rw=(-.92, -.34, .10), cst=(3, 56, 0), spn=(0, 12, 0), hip=(0, -.05, -.14), hipr=(0, 22, 0), hed=(0, -56, 0), rp=(.8, .2, -.6))
LOW = dict(rh=(.46, -.22, -.74), rw=(.34, -.86, -.30), cst=(10, -34, 0), spn=(4, -8, 0), hip=(0, -.06, -.20), hipr=(4, -18, 0), hed=(-8, 36, 0), rp=(1, -.7, -.2))
# where a blow is over that was not stopped, or went on after it was
DOWN = dict(rh=(-.18, .66, -.52), rw=(-.40, .60, -.70), cst=(24, 26, 0), spn=(9, 8, 0), hip=(0, .14, -.22), hipr=(8, 14, 0), hed=(-18, -26, 0), rp=(1, -.2, -.6))
ACROSS = dict(rh=(-.46, .62, -.10), rw=(-.94, .20, .04), cst=(8, 52, 0), spn=(3, 14, 0), hip=(0, .10, -.16), hipr=(3, 24, 0), hed=(-4, -50, 0), rp=(1, .1, -.6))
BACKHAND = dict(rh=(.78, .42, .24), rw=(.86, .10, .50), cst=(0, -40, 0), spn=(0, -10, 0), hip=(0, .10, -.12), hipr=(0, -20, 0), hed=(0, 40, 0), rp=(1, -.6, -.2))
RISING = dict(rh=(.30, .62, .52), rw=(.20, .30, .94), cst=(-10, -16, 0), spn=(-5, -4, 0), hip=(0, .12, -.04), hipr=(-4, -8, 0), hed=(4, 18, 0), rp=(1, -.4, -.5))
# at the moment two blades meet: the weight is in it, the knees are bent
MEET = dict(cst=(8, 4, 0), spn=(5, 2, 0), hip=(0, .10, -.15), hipr=(6, 2, 0), hed=(-10, -2, 0))
REST = dict(rh=None, rw=None, cst=None, spn=None, hip=None, hipr=None, hed=None, rp=None)
RUN = dict(rh=(.50, -.30, -.62), rw=(.34, -.86, -.22), cst=(20, -16, 0), spn=(9, -4, 0), hip=(0, .06, -.13), hipr=(10, -6, 0), hed=(-26, 18, 0), rp=(1, -.7, -.2), lh=(.24, .42, -.52))
LOOSE = dict(grip=(0,), lh=(.44, .22, -.66))
BOTH = dict(grip=(1,))
SOFT = {**LYING, 'rkneel': (0, 8), 'lkneel': (0, 8), 'rknee': (0, 0, -.17, .11), 'lknee': (0, 0, -.17, .11), 'grip': (0,)}
STAND = dict(REST, rkneel=(0, 8), lkneel=(0, 8), rleg=(0, 0, 0, 0), lleg=(0, 0, 0, 0), rknee=(0, 0, -.17, .11), lknee=(0, 0, -.17, .11), rfr=None, lfr=None, lp=None)


def kneeling(pose): return {**dict(rleg=(0, 0, 0, 0), lleg=(0, 0, 0, 0)), **{k: v for k, v in pose.items()}}


# ================================================================ the first half: the two alone
def they_meet(stage, her, him):
	"""0 to 5.3: they look at each other over the dead, they run, the first blow"""
	her.at(0, -5.0, 0).at(2.9, -5.0, 0).at(5.0, -.98, 0, 'in')
	him.at(0, 4.8, 0).at(2.5, 4.8, 0).at(5.0, 1.22, 0, 'soft')
	# (she has been at it all day)
	her.do(0, LOOSE, rh=(.36, .10, -.88), rw=(.30, .62, -.72), cst=(15, -4, 0), spn=(7, 0, 0), hed=(4, 0, 0), hip=(0, 0, -.09), tired=(1.0,), lids=(8, 0, 0))
	her.do(1.7, hed=(-12, 0, 0), cst=(10, -4, 0))
	her.do(2.4, BOTH, hip=(0, -.02, -.14), cst=(10, -14, 0), rh=(.26, .28, -.66), rw=(.62, .30, -.62), hed=(-10, 12, 0), tired=(.8,))
	her.do(3.1, RUN, lh=(.24, .42, -.52), grip=(1,), jaw=(3,))
	her.do(4.15, RUN).do(4.62, HIGH, hip=(0, .02, .02), jaw=(16,))
	her.up(4.50, 0).up(4.78, .50, 'out').up(5.0, .20, 'in').up(5.2, 0, 'in').air(4.52, 5.18)
	her.do(5.0, MEET, 'blow', cst=(16, 10, 0), jaw=(20,)).do(5.08, MEET, cst=(16, 10, 0))
	# (he looks up when he feels like it)
	him.do(0, rh=(.44, .04, -.90), rw=(.22, .60, -.76), hed=(24, 0, 0), cst=(9, 0, 0), spn=(3, 0, 0))
	him.do(1.3, hed=(24, 0, 0)).do(2.1, hed=(-6, 6, 8), cst=(-2, 0, 0)).do(2.6, hed=(-4, 0, 0), wing=(0, -14, 0))
	him.do(3.4, rh=(.56, -.20, -.70), rw=(.36, -.62, -.62), cst=(9, -14, 0), hipr=(5, -8, 0), hed=(-10, 14, 0), hip=(0, .04, -.10), lh=(.50, .34, -.50))
	him.do(4.25, rh=(.58, -.20, -.66)).do(4.66, OVER, HIGH, jaw=(10,), wing=(0, 26, 0))
	him.do(5.0, MEET, 'blow', cst=(16, 12, 0), jaw=(16,), wing=(0, -20, 0)).do(5.08, MEET, cst=(16, 12, 0))
	stage.tell(4.52, 'effort', who='ashka', much=1.4)
	stage.tell(4.70, 'effort', who='skarneth')
	stage.clash(5.0, (.10, .05, 1.98), hold=.10, much=1.8, what='clash-huge', into=.14, ashka=((.62, .20, .74), .86), skarneth=((-.70, .22, .42), .92))


def five_blows(stage, her, him):
	"""5.3 to 10.4: blow on blow; she goes under the wide one and opens his thigh"""
	her.at(5.10, -.98, 0).at(5.55, -1.62, .1, 'out').at(5.95, -1.38, .1).at(6.55, -.92, 0, 'in').at(7.15, -.86, .1).at(8.10, -.62, .1).at(8.5, -.86, .15)
	him.at(5.10, 1.22, 0).at(5.55, 1.45, 0, 'out').at(5.95, .40, 0, 'in').at(6.55, 1.02, 0, 'out').at(7.15, 1.22, 0).at(8.12, .88, 0).at(8.45, 1.75, 0, 'out')
	# his: from the right, at her waist. She takes it on her left, and gives
	him.do(5.50, WIDE, jaw=(4,)).do(5.95, ACROSS, 'blow', cst=(8, 22, 0), jaw=(12,))
	her.do(5.45, cst=(-8, -6, 0), hip=(0, -.10, -.12), rh=(.20, .30, -.10), rw=(.10, .10, 1), hed=(4, 4, 0), jaw=(4,))
	her.do(5.93, cst=(4, 26, 0), hip=(0, -.06, -.24), hipr=(2, 14, 0), hed=(-4, -20, 0), rh=(-.20, .50, -.30), rw=(-.10, .3, .95)).do(6.03, hip=(0, -.10, -.26))
	stage.tell(5.62, 'effort', who='skarneth')
	stage.clash(5.95, (-.72, .30, 1.30), ashka=((.06, .16, .95), .50), skarneth=((-.86, .34, -.12), .84))
	# hers: the same way back, over her left shoulder, at his neck
	her.do(6.28, HIGH_LEFT, jaw=(4,)).do(6.55, BACKHAND, 'blow', cst=(6, -14, 0), hed=(-8, 14, 0), jaw=(18,))
	him.do(6.25, hip=(0, -.06, -.06), cst=(-4, -10, 0)).do(6.53, rh=(.20, .52, .02), rw=(-.10, .25, .95), cst=(-5, -14, 0), hip=(0, -.12, -.08), hed=(6, 14, 0))
	stage.tell(6.36, 'effort', who='ashka')
	stage.clash(6.55, (.24, -.30, 1.92), ashka=((.70, -.42, .52), .92), skarneth=((-.34, -.30, .88), .55))
	# and low, at his knee
	her.do(6.86, LOW, jaw=(4,)).do(7.15, cst=(24, 18, 0), hip=(0, .10, -.34), hipr=(10, 12, 0), hed=(-26, -16, 0), jaw=(12,), ease='blow')
	him.do(6.80, rh=(.40, .34, .10)).do(7.13, rh=(.30, .42, -.60), rw=(-.30, .40, -.80), cst=(12, -6, 0), hip=(0, -.04, -.16), hed=(10, 6, 0))
	stage.clash(7.15, (.30, .36, .74), ashka=((.80, .34, -.36), .95), skarneth=((-.42, .10, -.86), .95))
	# she turns once round herself, and it all goes into the blade
	her.turn(7.25, 0).turn(7.95, 330, 'in').turn(8.10, 360, 'line').turn(8.2, 360)
	her.do(7.55, WIDE_LEFT, hip=(0, -.02, -.24), rw=(-.6, .5, .1)).do(7.86, WIDE, rh=(.70, .22, .05), jaw=(6,)).do(8.10, ACROSS, 'in', cst=(8, 10, 0), jaw=(22,))
	him.do(7.6, rh=(.44, .30, -.20), cst=(-2, -10, 0)).do(8.06, rh=(.30, .54, -.10), rw=(0, .15, 1), cst=(-3, -16, 0), hip=(0, -.06, -.14), lh=(.30, .70, .10), hed=(8, 14, 0))
	stage.tell(7.90, 'effort', who='ashka', much=1.3)
	stage.clash(8.10, (.42, .10, 1.52), much=1.4, ashka=((.90, .20, .12), .98), skarneth=((-.10, .10, .98), .36))
	# (that one moved him)
	him.jolt(8.12, 1.4, 1)
	him.do(8.32, lh=None)
	# he has had enough of it: the whole reach of his arm, at her head. She is not there
	him.do(8.62, WIDE, jaw=(6,), rh=(.80, -.22, .24), rw=(.45, -.82, .30), hip=(0, -.10, -.10)).do(8.98, rh=(.10, .92, -.05), rw=(-.55, .80, -.10), cst=(10, 14, 0), hed=(-2, -10, 0), hip=(0, .16, -.20), hipr=(8, 10, 0), jaw=(20,), ease='blow')
	him.do(9.16, ACROSS, 'line', cst=(12, 66, 0), hipr=(6, 34, 0))
	him.at(8.62, 1.60, 0).at(8.98, 1.15, 0, 'in').at(9.3, .95, .1)
	stage.tell(8.80, 'swing-heavy', who='skarneth')
	stage.tell(8.72, 'effort', who='skarneth', much=1.3)
	her.at(8.66, -.86, .2).at(9.02, -.10, .80, 'in').at(9.36, .55, 1.12, 'line').at(9.80, .62, 1.75, 'out')
	her.do(8.70, LOW, hip=(0, .02, -.30)).do(8.95, hip=(0, .16, -.62), cst=(44, -30, 0), spn=(16, -8, 0), hipr=(18, -20, 0), hed=(-40, 30, 0), rh=(.52, -.10, -.50), rw=(.55, -.70, .20), jaw=(4,))
	her.do(9.26, ACROSS, 'blow', hip=(0, .10, -.46), cst=(18, 40, 0), rh=(-.10, .74, -.30), rw=(-.7, .7, -.05), jaw=(18,)).do(9.50, hip=(0, .06, -.34), rh=(-.52, .52, -.20), rw=(-.95, -.1, .1))
	stage.tell(9.10, 'swing-light', who='ashka')
	stage.tell(9.22, 'cut', stage.over('skarneth', 9.22, 'lowerleg.r', (0, .10, .16)), 1.0, who='skarneth', way=[.3, .9, .2])
	him.jolt(9.22, 1.5, -1)
	him.do(9.48, hip=(.05, -.04, -.24), hipr=(8, 10, -9), cst=(22, 10, 8), hed=(20, -10, 0), jaw=(16,), rh=(.40, .20, -.72), rw=(.2, .5, -.8), lh=(.20, .30, -.86))
	stage.tell(9.30, 'hurt', who='skarneth')
	# she is round him and out of his reach, and again between him and the west
	her.do(10.1, REST, jaw=(8,), tired=(1.0,)).at(10.2, -.30, 2.05).at(10.9, -1.35, 1.05)
	him.at(9.9, 1.05, -.05).do(10.2, hip=(.02, 0, -.10), hipr=(3, 0, -3), cst=(6, -4, 2), hed=(-4, 0, 4), jaw=(2,), rh=(.44, .02, -.80), rw=(.3, .3, -.9))


def the_lock(stage, her, him):
	"""10.4 to 15.4: blade against blade, his weight on her; her heels plough. She lets go sideways and he falls past her"""
	him.at(10.75, 1.05, 0).at(11.45, -.06, .20, 'in')
	her.at(11.10, -1.50, .60).at(11.45, -1.72, .30)
	him.do(10.95, OVER, jaw=(6,), hip=(0, -.06, -.04), rh=(.16, -.02, .95)).do(11.45, MEET, 'blow', cst=(20, 8, 0), spn=(9, 0, 0), hed=(6, -4, 0), jaw=(14,), rh=(.10, .7, -.05))
	her.do(11.05, rh=(.20, .34, -.20), rw=(-.2, .1, 1), hip=(0, -.02, -.16), cst=(-2, -4, 0)).do(11.40, rh=(.10, .56, .30), rw=(-.80, .25, .55), hip=(0, .02, -.22), cst=(-4, 0, 0), hed=(-6, 0, 0), jaw=(8,))
	stage.tell(11.10, 'effort', who='skarneth', much=1.2)
	# the point where they are crossed: down a little and west, as he leans
	def crossed(t):
		k = max(0, min(1, (t - 11.95) / 2.5)); s = k * k * (3 - 2 * k)
		shake = .012 * math_sin(t * 41) + .008 * math_sin(t * 67)
		return (-.98 - 1.72 * s, .26 + shake, 1.78 - .20 * min((t - 11.45) / .8, 1) - .10 * s + shake)
	stage.clash(11.45, crossed, hold=3.15, much=1.6, into=.12, out=.22, what='lock',
		ashka=(lambda t: (.30, -.62, .72), .52), skarneth=(lambda t: (-.44, .74, .30), .62))
	her.jolt(11.45, 1.8)
	her.slides(11.45, 11.75).at(11.75, -1.98, .28, 'out').at(11.95, -1.98, .28).at(14.45, -3.70, .28).slides(12.0, 14.4)
	him.at(11.75, -.18, .22).at(11.95, -.20, .22).at(14.45, -1.92, .24)
	him.do(12.1, hip=(0, .22, -.24), hipr=(14, 0, 0), cst=(24, 4, 0), spn=(12, 0, 0), hed=(10, -6, -8), jaw=(8,), smile=(10, 0, 0))
	her.do(12.0, hip=(0, .16, -.30), hipr=(16, 0, 0), cst=(8, 2, 0), spn=(8, 0, 0), hed=(-22, 4, 6), jaw=(14,), tired=(1.0,), lf=(.10, .34, 0), rf=(.10, -.46, 0))
	# (his other hand comes to the back of the blade: now she carries two arms)
	him.hand(12.7, 14.45, lambda t: tuple(a + b * .55 for a, b in zip(crossed(t), (-.40, .66, .26))), 'l', .5, .2)
	her.do(13.4, hip=(0, .10, -.42), hipr=(14, 0, 0), cst=(-2, -4, 0), hed=(-14, 6, 10), jaw=(20,))
	him.do(13.6, hip=(0, .28, -.30), cst=(30, 6, 0), hed=(6, -8, -10), jaw=(12,))
	stage.tell(11.9, 'strain', who='ashka', much=1.2)
	stage.tell(12.4, 'growl', who='skarneth')
	stage.tell(12.05, 'slide', who='ashka', long=2.3)
	# she stops holding
	her.at(14.62, -3.62, .40).at(15.05, -2.95, 1.42, 'out').at(15.7, -3.05, 1.62)
	her.do(14.66, hip=(0, .06, -.34), cst=(10, 34, 6), hipr=(4, 20, 0), hed=(-4, -20, 0), rh=(-.30, .40, .10), rw=(-.6, .2, .7), jaw=(6,), lf=None, rf=None).do(15.05, WIDE, 'soft', hip=(0, .02, -.26))
	him.at(14.62, -2.10, .18).at(15.02, -3.35, .02, 'in').at(15.40, -3.62, -.08, 'out').at(15.75, -3.55, -.05)
	him.do(14.95, DOWN, 'in', hip=(0, .26, -.36), cst=(40, 14, 0), hipr=(18, 4, 0), hed=(-10, 0, 0), jaw=(16,), smile=(0, 0, 0), lh=(.62, .46, -.20))
	stage.tell(14.98, 'step-heavy', who='skarneth', much=1.6)
	stage.tell(14.95, 'ground', (-4.4, -.05, .05), .7)


def thrown(stage, her, him):
	"""15.4 to 22: the back of his hand; she goes through the air, and crawls for the brand; the cleaver splits the ground where she was"""
	# she comes in for his back; his left arm is already on its way round
	her.do(15.42, HIGH, jaw=(16,)).at(15.95, -3.20, 1.10, 'in')
	him.turn(15.35, 0).turn(15.62, -36).turn(15.98, 26, 'in').turn(16.5, 0)
	him.do(15.60, cst=(8, 54, 0), spn=(4, 14, 0), hipr=(4, 20, 0), hip=(0, 0, -.20), hed=(-4, -40, 0), lh=(-.50, .50, .02), lp=(.6, .2, -.7), rh=(.50, .10, -.70), rw=(.3, .2, -.9), jaw=(6,))
	him.do(15.98, cst=(2, -34, 0), spn=(0, -10, 0), hipr=(2, -16, 0), hip=(0, .10, -.16), hed=(-6, 34, 0), lh=(.62, .70, .02), jaw=(22,), ease='blow')
	him.do(16.20, cst=(4, -56, 0), lh=(.98, .16, .12), hed=(-6, 46, 0))
	stage.tell(15.72, 'effort', who='skarneth', much=1.5)
	stage.tell(15.97, 'punch', stage.over('ashka', 15.97, 'chest', (0, -.1, .3)), 1.6, who='ashka', way=[-.7, .5, .3])
	stage.tell(16.0, 'hurt', who='ashka', much=1.4)
	# through the air, on her back, over the dead, and once over
	her.at(15.98, -3.22, 1.12).at(16.55, -5.05, 2.05, 'line').at(17.25, -6.15, 2.55, 'out')
	her.up(15.98, 0).up(16.24, .62, 'out').up(16.56, 0, 'in').air(15.98, 16.58).still(16.58, 21.6)
	her.do(16.02, SOFT, 'out', hip=(0, -.06, -.02), hipr=(-14, 0, 10), cst=(16, 24, 0), hed=(20, 30, 0), rh=(.70, .55, .30), lh=(.70, .62, .20), jaw=(24,), rleg=(0, 10, 6, 20), lleg=(0, 30, 6, 40))
	her.do(16.30, hipr=(-58, 0, 16), hip=(0, 0, -.18), cst=(18, 0, 0), hed=(22, 0, 0), rh=(.86, .50, .10), lh=(.90, .40, .20), rleg=(1, 40, 10, 30), lleg=(1, 64, 12, 50))
	her.do(16.56, LYING, 'in', hip=(0, .02, -.92), hipr=(-88, 0, 0), hed=(20, 0, 0), rh=(.96, .10, .10), lh=(.96, .06, .16), jaw=(18,), rleg=(1, 26, 10, 40), lleg=(1, 40, 10, 50))
	her.do(16.72, hed=(-6, 0, 0), rleg=(1, 40, 12, 40), lleg=(1, 60, 10, 60))
	her.do(17.25, hipr=(-89, 0, 186), hip=(0, .02, -.90), rleg=(1, 6, 8, 16), lleg=(1, 4, 8, 10), rh=(.76, .1, .40), lh=(.70, .16, .50), hed=(-14, 10, 0), jaw=(10,), rp=(1, .2, 0), lp=(1, .2, 0))
	stage.tell(16.57, 'fall', (-5.05, 2.05, .1), 1.6, who='ashka')
	stage.tell(16.6, 'slide', who='ashka', long=.8)
	# the brand goes its own way
	her.brand = [(16.02, None), (16.5, (-5.3, 1.2, 1.3), (3.4, .2, 1.2)), (17.0, (-6.9, 1.35, .16), (1.75, .1, 2.0)), (17.35, (-7.45, 1.45, .07), (1.54, .05, 2.5)), (20.62, (-7.45, 1.45, .07), (1.54, .05, 2.5)), (20.80, None)]
	stage.tell(17.0, 'blade-falls', (-6.9, 1.35, .1), .6)
	# he takes his time
	him.do(16.9, REST, lh=None, lp=None, jaw=(0,), hed=(8, 0, 0)).at(17.4, -3.55, .10).at(20.05, -5.70, 1.55, 'soft')
	him.do(18.4, hed=(12, 6, 8), smile=(12, 0, 0)).do(19.7, hed=(16, 0, 0), smile=(0, 0, 0))
	# she drags herself to it
	her.do(18.0, hed=(-34, 8, 0), cst=(-12, 0, 0), jaw=(8,), tired=(1.0,))
	her.at(18.1, -6.15, 2.55)
	for i in range(3):
		t, k = 18.3 + i * .72, i % 2
		one, two = ('l', 'r') if k else ('r', 'l')
		her.do(t, {one + 'h': (.40, .10, .92), two + 'h': (.62, .16, .10), one + 'leg': (1, 4, 10, 14), two + 'leg': (1, 34, 34, 74)}, cst=(-14, 12 if k else -12, 0), hed=(-36, -8 if k else 8, 0))
		her.do(t + .46, {one + 'h': (.56, .14, .30), one + 'leg': (1, 20, 24, 50)}, 'soft')
		her.at(t + .10, -6.15 - .30 * i, 2.55 - .10 * i).at(t + .58, -6.15 - .30 * (i + 1), 2.55 - .10 * (i + 1))
		stage.tell(t + .2, 'crawl', who='ashka')
	# the cleaver goes up, and comes down where she lies
	him.do(19.55, rh=(.46, -.04, -.88), rw=(.2, -.5, -.8), cst=(8, -6, 0)).do(20.30, OVER, jaw=(6,), hip=(0, -.04, .02), rh=(.18, -.06, .98), cst=(-18, -8, 0)).do(20.86, DOWN, 'blow', rh=(.05, .84, -.62), rw=(0, .72, -.70), cst=(44, 4, 0), spn=(16, 0, 0), hip=(0, .20, -.42), hipr=(18, 0, 0), hed=(-18, 0, 0), jaw=(22,))
	him.at(20.45, -5.72, 1.62).at(20.86, -5.45, 1.85, 'in')
	stage.tell(20.55, 'effort', who='skarneth', much=1.6)
	stage.tell(20.70, 'swing-heavy', who='skarneth')
	stage.tell(20.86, 'ground', (-7.05, 2.25, .05), 1.5)
	# she rolls out from under it, over the brand, and has it
	her.at(20.44, -7.05, 2.25).at(20.98, -7.75, 1.52, 'line')
	her.do(20.44, hipr=(-89, 0, 186), lleg=(1, 6, 8, 20), rleg=(1, 6, 8, 20)).do(20.98, hipr=(-89, 0, 452), hip=(0, .02, -.86), rh=(.30, .50, .10), lh=(.30, .50, .0), cst=(10, 0, 0), ease='line')
	her.still(21.6, 22.35)
	her.do(21.45, kneeling(ONE_KNEE), hipr=(6, -6, 360), hip=(0, .04, -.56), cst=(22, -10, 0), spn=(8, 0, 0), hed=(-22, 8, 0), rh=(.46, .24, -.62), rw=(.50, .60, -.40), rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), lh=(.30, .40, -.70), jaw=(12,), rp=None, lp=None)
	him.do(21.30, cst=(40, 4, 0)).do(21.75, rh=(.34, .40, -.30), rw=(.2, .5, .2), cst=(4, -6, 0), spn=(2, 0, 0), hip=(0, -.06, -.10), hipr=(2, 0, 0), hed=(6, 4, 0), jaw=(4,))
	stage.tell(21.4, 'skulls', (-7.05, 2.25, .1), .8)


def fury(stage, her, him):
	"""22 to 31: the brand burns. Three blows, the last across his face; one knee. He looks at the blood, and gets up"""
	her.do(22.35, STAND, BOTH, hipr=(4, -6, 360), hip=(0, 0, -.16), rh=(.30, .36, -.30), rw=(.35, .40, .80), cst=(8, -14, 0), hed=(-10, 12, 0), jaw=(30,), tired=(.7,))
	her.same(22.35, hipr=(4, -6, 0))
	stage.tell(22.0, 'ignite', who='ashka', much=1.0)
	stage.tell(22.25, 'scream', who='ashka', much=1.5)
	her.at(21.7, -7.75, 1.55).at(22.4, -7.55, 1.50)
	him.at(21.3, -5.45, 1.85).at(22.3, -5.10, 1.35)
	him.do(22.5, REST, hed=(-4, 0, -6), jaw=(0,))
	# one: from over her head. He takes it with his arm nearly straight, and goes back
	her.do(22.85, OVER, rh=(.12, .02, .95), jaw=(12,)).do(23.35, MEET, 'blow', cst=(22, 6, 0), jaw=(26,)).at(22.75, -7.4, 1.45).at(23.35, -6.02, 1.25, 'in')
	him.do(23.0, hip=(0, -.04, -.10)).do(23.32, rh=(.05, .62, .34), rw=(-.86, .20, .40), cst=(-6, 4, 0), hip=(0, -.10, -.16), hed=(8, 0, 0), jaw=(8,)).at(23.35, -4.22, 1.15)
	stage.clash(23.35, (-5.12, 1.15, 2.02), much=1.7, what='clash-fire', ashka=((.72, .10, .52), .90), skarneth=((-.40, .86, .18), .70))
	him.at(23.75, -3.42, 1.02, 'out').slides(23.38, 23.72)
	# two: from the left, without a breath between
	her.do(23.66, HIGH_LEFT, jaw=(10,)).do(24.02, BACKHAND, 'blow', cst=(8, -14, 0), jaw=(26,)).at(23.55, -5.9, 1.25).at(24.02, -4.62, 1.02, 'in')
	him.do(24.0, rh=(.42, .40, .10), rw=(.20, .30, .92), cst=(-8, -18, 0), hip=(0, -.14, -.16), hed=(10, 16, 0)).at(24.02, -3.02, .85)
	stage.clash(24.02, (-3.62, .62, 1.84), much=1.7, what='clash-fire', ashka=((.80, -.34, .36), .92), skarneth=((-.20, .10, .95), .46))
	him.at(24.42, -1.95, .66, 'out').slides(24.05, 24.36)
	stage.tell(22.95, 'effort', who='ashka', much=1.3)
	stage.tell(23.75, 'effort', who='ashka', much=1.4)
	stage.tell(24.12, 'effort', who='skarneth', much=.8)
	# three: she beats his blade down
	her.do(24.34, HIGH, jaw=(12,)).do(24.68, DOWN, 'blow', cst=(20, 14, 0), jaw=(24,)).at(24.68, -2.75, .60, 'in')
	him.do(24.66, rh=(.30, .52, -.26), rw=(-.62, .50, .30), cst=(4, -6, 0), hip=(0, -.10, -.22), hed=(4, 4, 0)).at(24.68, -1.10, .52)
	stage.clash(24.68, (-1.92, .58, 1.36), much=1.6, what='clash-fire', ashka=((.86, .16, .10), .86), skarneth=((-.72, .30, -.30), .78))
	him.do(24.95, rh=(.42, .20, -.86), rw=(.1, .4, -.9), cst=(16, -16, 0), hed=(6, 10, 0), hip=(0, -.04, -.26))
	# and up, across his face
	her.do(24.94, WIDE_LEFT, rh=(-.40, .40, -.40), rw=(-.80, .10, -.50), hip=(0, 0, -.28), jaw=(10,)).do(25.24, RISING, 'blow', rh=(.50, .66, .62), rw=(.40, .60, .70), hip=(0, .16, .02), cst=(-6, -18, 0), jaw=(34,)).at(25.24, -2.02, .60, 'in')
	stage.tell(25.02, 'swing-light', who='ashka', much=1.4)
	stage.tell(25.20, 'cut', stage.over('skarneth', 25.20, 'head', (0, -.12, .10)), 1.7, who='skarneth', way=[.5, -.3, .8])
	stage.tell(25.24, 'hurt', who='skarneth', much=1.5)
	her.do(25.55, BACKHAND, rh=(.70, .24, .55), jaw=(10,)).do(26.4, REST, LOOSE, hip=(0, 0, -.12), cst=(14, -4, 0), hed=(-8, 0, 0), jaw=(10,), tired=(1.0,)).at(25.7, -1.95, .62).at(26.6, -2.35, .55)
	him.do(25.36, hed=(-24, -58, 10), cst=(-14, -34, 6), hipr=(-6, -20, 0), hip=(0, -.12, -.10), jaw=(24,), lh=(.60, .30, .30), wing=(0, 34, 0), ease='out').at(25.24, -.95, .50).at(25.75, .10, .28, 'out')
	him.turn(25.24, 0).turn(25.7, -70, 'out').turn(26.5, -52).turn(29.4, -30).turn(30.2, 0)
	him.do(26.05, hip=(0, .02, -.34), hed=(30, -20, 0), cst=(30, -10, 0), hipr=(10, 0, 0), lh=(.30, .50, -.60), wing=(0, 0, 0), jaw=(14,)).still(26.1, 29.7)
	him.do(26.55, kneeling(ONE_KNEE), 'in', hip=(0, .04, -.58), cst=(34, 0, 0), spn=(12, 0, 0), hed=(26, -6, 0), rh=(.40, .44, -.60), rw=(.02, .16, 1), rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), jaw=(10,))
	stage.tell(26.52, 'fall', (.15, .3, .1), 1.1, who='skarneth')
	# (he holds himself by the hilt; the other hand goes to where it burns)
	him.do(27.5, cst=(28, 0, 0), jaw=(4,), lhead=(1, .10, .52, -.02), lp=(1, -.2, -.6), hed=(18, 8, 0)).do(28.2, lhead=(1, .10, .52, -.02), hed=(16, 8, 0))
	him.do(28.75, lhead=(1, .10, 1.55, -.55), hed=(26, 12, 0), jaw=(0,)).do(29.25, lhead=(1, .10, 1.55, -.55), hed=(22, 12, 0))
	him.do(29.55, hed=(-8, 30, 0), lhead=(0, .10, 1.4, -.5), lids=(-6, 0, 0))
	stage.tell(29.6, 'growl', who='skarneth', much=1.4)


def he_stops_playing(stage, her, him):
	"""31 to 38: her wrist, his knee, the cleaver through her side. She is on her knees; he raises it for the last blow"""
	him.do(30.35, STAND, hip=(0, 0, -.05), cst=(-6, 0, 0), hed=(6, 0, 0), wing=(0, -46, 0), wingmid=(0, -20, 0), rh=(.52, .06, -.80), rw=(.4, .5, -.7), lh=(.52, .16, -.70), lp=None, lids=None, jaw=(3,), lhead=(0, .10, 1.4, -.5))
	him.at(30.2, .10, .28).at(30.9, -.10, .24)
	her.do(29.7, cst=(12, -10, 0), hed=(-10, 10, 0), hip=(0, 0, -.14), rh=(.36, .20, -.66), rw=(.50, .56, -.50), jaw=(8,)).do(30.1, hed=(-14, 0, 0)).do(30.55, BOTH, OVER, jaw=(16,)).at(30.3, -2.35, .55).at(31.0, -1.28, .38, 'in')
	stage.tell(30.6, 'effort', who='ashka', much=1.4)
	her.do(31.0, cst=(4, 2, 0), hip=(0, .10, -.02), hed=(-6, 0, 0), jaw=(22,), ease='blow')
	# the blow does not come down: he has her by the wrist, and lifts
	caught = lambda t: (-.66 + .10 * ease(t, 31.05, 31.5), .30, 1.98 + .22 * ease(t, 31.1, 31.6) - .30 * ease(t, 32.0, 32.25))
	him.hand(31.0, 32.45, caught, 'l', .16, .2)
	her.hand(31.0, 32.45, lambda t: tuple(a + b for a, b in zip(caught(t), (-.02, -.02, .05))), 'r', .10, .16)
	him.do(31.0, cst=(-4, 16, 0), hed=(10, -6, 0), hip=(0, .04, -.06)).do(31.6, hed=(20, -6, 8), cst=(4, 18, 0), smile=(14, 0, 0))
	stage.tell(31.02, 'grab', (-.66, .3, 2.0), 1.0)
	her.jolt(31.02, 1.2)
	her.do(31.35, LOOSE, lh=(.10, .62, .34), hip=(0, .10, .03), hipr=(-4, 0, 0), cst=(-8, 8, 0), hed=(-16, 0, 0), jaw=(10,), lfr=(22, 8, 0), rfr=(26, 8, 0))
	stage.tell(31.35, 'strain', who='ashka', much=.8, long=.7)
	# his knee
	him.do(31.86, hipr=(-4, 0, 0), smile=(0, 0, 0)).do(32.05, rleg=(1, 96, 0, 104), hip=(0, .08, -.02), cst=(16, 10, 0), ease='in').do(32.18, rleg=(1, 92, 0, 100)).do(32.45, rleg=(0, 30, 0, 50), hip=(0, .02, -.08))
	stage.tell(32.05, 'punch', (-.95, .33, 1.10), 1.4, who='ashka', way=[-.8, 0, .4])
	stage.tell(32.08, 'hurt', who='ashka', much=1.3)
	her.do(32.16, hip=(0, -.16, .02), hipr=(24, 0, 0), spn=(20, 0, 0), cst=(26, 0, 0), hed=(18, 0, 0), jaw=(28,), ease='out').at(32.05, -1.28, .38).at(32.2, -1.42, .38, 'out')
	# he lets her go, and does what he came for
	him.do(32.62, WIDE, rh=(.78, -.16, .02), jaw=(6,)).do(32.98, rh=(.10, .82, -.34), rw=(-.55, .80, -.10), cst=(12, 12, 0), hip=(0, .12, -.18), hipr=(6, 10, 0), hed=(0, -8, 0), jaw=(18,), ease='blow').do(33.14, ACROSS, 'line', cst=(12, 56, 0))
	her.do(32.62, hip=(0, -.06, -.10), hipr=(8, 0, 0), spn=(10, 0, 0), cst=(16, 10, 0), hed=(2, 0, 0), rh=(.40, .30, -.40), rw=(.4, .5, .3), lh=(.10, .40, -.40), lfr=None, rfr=None, jaw=(10,)).at(32.7, -1.62, .40)
	stage.tell(32.72, 'effort', who='skarneth', much=1.3)
	stage.tell(32.82, 'swing-heavy', who='skarneth')
	stage.tell(32.96, 'cut', stage.over('ashka', 32.96, 'spine', (.1, -.05, .05)), 2.0, who='ashka', way=[-.5, .8, .3])
	stage.tell(33.0, 'hurt', who='ashka', much=1.8)
	her.jolt(32.97, 2.2, 1)
	her.do(33.15, hip=(-.04, -.08, -.08), hipr=(6, 20, 10), spn=(8, 6, 8), cst=(10, 26, 8), hed=(-10, 10, 0), jaw=(26,), rh=(.62, .24, -.50), rw=(.5, .4, -.6), lchest=(0, .1, .2, -.5), ease='out')
	her.do(33.7, hip=(0, 0, -.12), hipr=(6, 8, 4), cst=(22, 6, 6), hed=(8, 0, 0), jaw=(12,), lchest=(1, .16, .22, -.62), lp=(1, -.4, -.4))
	# (a hand on it; she looks at him as if there were something to say; her knees go)
	her.do(34.25, hip=(0, .02, -.20), cst=(18, 0, 4), hed=(-6, 0, 0)).still(34.4, 41.3)
	her.do(34.80, kneeling(KNEEL), 'in', rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), hip=(0, .02, -.60), cst=(30, 0, 4), spn=(10, 0, 0), hed=(20, 0, 0), lchest=(1, .16, .22, -.62), rh=(.34, .52, -.36), rw=(.06, .16, -1), jaw=(8,), lp=(1, -.4, -.4))
	stage.tell(34.78, 'fall', (-1.62, .4, .1), .9, who='ashka')
	him.do(33.8, REST, jaw=(0,), hed=(16, 0, 0), lh=None).at(33.4, -.10, .24).at(34.9, -.10, .24).at(35.6, -.28, .30)
	him.do(35.5, hed=(24, 0, 10), cst=(6, 0, 0), smile=(12, 0, 0))
	# up, slowly: he wants her to see it
	him.do(36.9, OVER, rh=(.20, .04, 1.0), rw=(.10, -.30, .92), cst=(-14, -8, 0), hip=(0, -.06, .02), hed=(24, 4, 0), wing=(0, -60, 0), wingmid=(0, -26, 0), smile=(0, 0, 0), jaw=(4,))
	her.do(36.3, hed=(20, 0, 0)).do(37.0, hed=(-30, 0, 0), cst=(16, 0, 0), jaw=(6,))
	stage.tell(36.9, 'raised', who='skarneth')
	him.do(37.45, rh=(.20, -.04, 1.0), rw=(.10, -.62, .72), cst=(-18, -8, 0))


def math_sin(x):
	import math
	return math.sin(x)


def ease(t, a, b):
	k = max(0, min(1, (t - a) / (b - a)))
	return k * k * (3 - 2 * k)


ALONE = (they_meet, five_blows, the_lock, thrown, fury, he_stops_playing)



# ================================================================ the second half: three of them
def stopped(stage, her, him, orsen, sylie):
	"""38 to 45: an anchor maul between her and the end; white wings behind him; six metres through the dead; she is pulled to her feet"""
	him.do(38.02, rh=(.20, -.06, 1.0), jaw=(8,)).do(38.30, 'blow', rh=(.02, .74, .02), rw=(-.2, .9, -.5), cst=(26, 6, 0), spn=(9, 0, 0), hip=(0, .14, -.20), hipr=(10, 0, 0), hed=(4, 0, 0), jaw=(16,), wing=(0, 10, 0), wingmid=(0, 0, 0))
	stage.tell(38.05, 'effort', who='skarneth', much=1.5)
	stage.tell(38.16, 'swing-heavy', who='skarneth')
	orsen.at(36.2, -8.2, -2.3).at(38.24, -2.42, -.26, 'line')
	orsen.do(36.2, cst=(20, -14, 0), hip=(0, .06, -.12), rh=(.46, -.10, -.60), rw=(.4, -.7, .3), hed=(-20, 10, 0), jaw=(8,)).do(37.7, rh=(.50, -.20, -.40))
	orsen.do(38.26, 'blow', rh=(.20, .60, .10), rw=(.0, .8, .4), cst=(12, 10, 0), hip=(0, .16, -.26), hipr=(10, 6, 0), hed=(-14, -6, 0), jaw=(24,))
	stage.tell(38.0, 'effort', who='orsen', much=1.6)
	held = lambda t: (-1.42 + .010 * math_sin(t * 47), .30, 1.52 - .07 * ease(t, 38.3, 38.9) + .22 * ease(t, 39.2, 39.6) + .010 * math_sin(t * 61))
	stage.clash(38.30, held, hold=1.3, much=2.0, into=.14, out=.2, what='clash-huge', skarneth=(lambda t: (-.72, .02, -.40), 1.12), orsen=(lambda t: (.86, .46, .30), .72))
	orsen.jolt(38.32, 2.0).jolt(38.5, 1.0)
	him.jolt(38.32, 1.6)
	orsen.do(38.9, hip=(0, .12, -.36), cst=(6, 8, 0), jaw=(12,)).do(39.5, hip=(0, .16, -.16), cst=(-4, 6, 0), jaw=(26,))
	# (what is this; and he leans on it)
	him.do(38.55, hed=(8, 0, 0)).do(38.95, hed=(-2, 26, -10), cst=(28, 10, 0), jaw=(4,)).do(39.45, hed=(4, 26, -6), jaw=(10,))
	stage.tell(38.6, 'strain', who='skarneth', much=.8)
	stage.tell(39.35, 'shout', who='orsen', much=1.5)
	# she has not understood yet that she lives
	her.do(38.36, 'out', cst=(34, 0, 0), hed=(26, 0, 0), jaw=(14,)).do(39.3, hed=(-22, 16, 0), cst=(24, 0, 0), jaw=(6,))
	# he heaves it off, upward: all of him open
	orsen.do(39.82, 'blow', RISING, rh=(.30, .50, .74), hip=(0, .18, .02), jaw=(30,)).do(40.25, HIGH, rh=(.44, .10, .44), jaw=(12,))
	him.do(39.84, 'out', rh=(.70, .10, .80), rw=(.4, -.5, .8), cst=(-20, -18, 0), spn=(-8, 0, 0), hip=(0, -.14, -.06), hipr=(-6, 0, 0), hed=(6, 10, 0), jaw=(18,), wing=(0, 40, 0)).at(39.55, -.28, .30).at(39.95, .10, .30, 'out')
	# out of the dark behind him, with both feet off the ground
	sylie.faces(0, 'skarneth').at(38.4, 7.4, -2.6).at(39.45, 3.4, -.9, 'line').at(40.12, .98, -.42, 'line').at(40.5, .72, -1.15, 'out')
	sylie.up(39.35, 0).up(39.78, 1.15, 'out').up(40.14, .42, 'in').up(40.30, 0, 'in').air(39.37, 40.30)
	sylie.do(39.40, cst=(18, -14, 0), hip=(0, .04, -.12), rh=(.50, -.20, -.40), rw=(.4, -.8, .1), jaw=(4,))
	sylie.do(39.80, HIGH, rh=(.36, -.16, .74), hipr=(8, -20, 0), wing=(0, 30, 0), jaw=(10,)).do(40.14, 'blow', DOWN, cst=(30, 34, 0), jaw=(24,)).do(40.42, hip=(0, .06, -.40), cst=(26, 40, 0), rh=(-.34, .56, -.56))
	stage.tell(39.82, 'effort', who='sylie', much=1.3)
	stage.tell(39.98, 'swing-light', who='sylie', much=1.3)
	stage.tell(40.10, 'cut', stage.over('skarneth', 40.10, 'chest', (0, .22, .16)), 1.8, who='skarneth', way=[.6, -.3, .7])
	stage.tell(40.13, 'hurt', who='skarneth', much=1.5)
	him.jolt(40.11, 2.0, 1)
	him.do(40.30, 'out', cst=(-26, 8, 8), hed=(-20, 10, 0), hip=(0, .14, -.04), lh=(.70, -.10, .40), rh=(.76, -.10, .30), jaw=(28,), wing=(0, 60, 0))
	# he turns to see who did that, and the maul is already on its way
	him.faces(40.45, 'sylie').do(40.75, cst=(6, -20, 0), hed=(0, -10, 0), rh=(.66, .10, -.10), rw=(.5, .3, .3), lh=(.5, .3, -.3), hip=(0, 0, -.10), jaw=(10,), wing=(0, 10, 0))
	orsen.at(39.6, -2.42, -.26).at(40.55, -2.05, .25).at(41.0, -1.18, .30, 'in')
	orsen.do(40.62, WIDE, rh=(.70, -.24, .10), rw=(.2, -.95, .2), hip=(0, -.08, -.22), jaw=(6,)).do(41.0, 'blow', ACROSS, rh=(-.10, .80, .14), rw=(-.5, .85, .1), cst=(10, 40, 0), hip=(0, .20, -.14), jaw=(32,)).do(41.35, ACROSS, rh=(-.50, .50, .30), cst=(6, 66, 0), jaw=(16,))
	stage.tell(40.72, 'effort', who='orsen', much=1.7)
	stage.tell(40.86, 'maul-swing', who='orsen')
	stage.tell(40.98, 'maul', stage.over('skarneth', 40.98, 'spine', (0, 0, .15)), 2.0, who='skarneth', way=[1, .1, .4])
	stage.tell(41.02, 'hurt', who='skarneth', much=1.3)
	him.at(40.95, .12, .30).at(41.25, 1.35, .42, 'line').at(42.05, 3.55, .66, 'out').slides(41.18, 42.05).up(40.97, 0).up(41.08, .22, 'out').up(41.2, 0, 'in').air(40.98, 41.18)
	him.faces(41.3, 'ashka')
	him.do(41.12, 'out', cst=(24, -30, 22), spn=(12, 0, 10), hip=(.08, -.10, -.06), hipr=(6, 0, 16), hed=(10, 20, 10), rh=(.80, .30, .20), lh=(.70, .50, .20), jaw=(24,), wing=(0, 30, 0))
	him.do(41.62, hip=(0, .06, -.52), cst=(40, 10, 0), spn=(14, 0, 0), hipr=(16, 0, 0), hed=(-20, 0, 0), lh=(.40, .56, -.92), rh=(.70, -.10, -.50), rw=(.5, -.6, -.3), jaw=(10,), wing=(0, 24, 0))
	stage.tell(41.2, 'slide', who='skarneth', long=.85, much=1.6)
	stage.tell(41.25, 'skulls', (1.5, .4, .1), 1.5)
	# hands under her arms
	sylie.at(41.2, .72, -1.15).at(42.35, -1.12, -.42).faces(41.2, 'ashka').do(41.5, REST, wing=(0, 0, 0), jaw=(2,), rh=(.44, .10, -.70), rw=(.3, .6, -.7)).do(42.4, hip=(0, .08, -.34), cst=(26, -8, 0), hed=(-10, 0, 0), lh=(.30, .70, -.30))
	her.do(41.0, hed=(-10, 30, 0), cst=(16, 10, 0)).still(41.3, 42.62)
	her.do(42.45, lh=(.20, .60, .10), lchest=(0, .16, .22, -.62), lp=None, hed=(-16, 30, 0))
	her.do(42.75, kneeling(ONE_KNEE), hip=(0, .06, -.52), cst=(24, 0, -4), rh=(.40, .30, -.60), rw=(.3, .5, -.8), jaw=(14,))
	her.do(43.35, STAND, hip=(0, 0, -.12), cst=(20, 0, -5), hed=(-14, 0, 0), jaw=(8,), rh=(.40, .22, -.70), rw=(.3, .6, -.7), rknee=None, lknee=None)
	arm = lambda t: tuple(a + b for a, b in zip(her.joint(t, 'lowerarm.l'), (0, 0, .02)))
	sylie.hand(42.55, 43.7, arm, 'l', .25, .3)
	stage.tell(42.8, 'strain', who='ashka', much=1.0)
	sylie.do(43.35, hip=(0, .02, -.06), cst=(8, 0, 0), hed=(0, 0, 0)).at(43.4, -1.12, -.46).faces(43.9, 'skarneth').do(44.2, REST, hip=(0, -.02, -.14), cst=(8, -20, 0), rh=(.42, .20, -.40), rw=(.4, .7, .1)).at(44.5, -.72, -1.22)
	orsen.do(42.0, REST, jaw=(4,), hip=(0, 0, -.10), cst=(6, -8, 0), rh=(.36, .20, -.52), rw=(.2, .7, .4)).at(42.0, -1.05, .40).at(43.4, .28, .98)
	her.at(43.2, -1.62, .40).at(44.4, -1.32, .16)
	her.do(43.9, lchest=(1, .16, .22, -.62)).do(44.3, lchest=(1, .16, .22, -.62)).do(44.75, BOTH, lchest=(0, .16, .22, -.62), rh=(.28, .34, -.34), rw=(.4, .6, .4), cst=(12, -12, 0), hip=(0, 0, -.18), hed=(-10, 12, 0))
	# and he gets up again, and has three to kill
	him.do(42.6, hed=(-6, 0, 0)).still(42.05, 43.2).do(43.5, REST, hip=(0, -.02, -.10), cst=(8, 0, 0), hed=(8, 0, 6), rh=(.62, .10, -.62), rw=(.5, .5, -.5), lh=(.6, .2, -.6), jaw=(2,), wing=(0, 0, 0))
	him.do(43.95, hip=(0, .04, -.24), cst=(22, 0, 0), hed=(10, 0, 0), wing=(0, 20, 0)).do(44.32, 'out', cst=(-14, 0, 0), spn=(-6, 0, 0), hip=(0, .06, .0), hed=(-18, 0, 0), jaw=(38,), rh=(.96, .10, -.20), rw=(.7, .2, .5), lh=(.96, .16, -.16), wing=(0, -58, 0), wingmid=(0, -24, 0)).do(45.0, cst=(-8, 0, 0), jaw=(34,), hed=(-10, 0, 0))
	stage.tell(44.2, 'roar', who='skarneth', much=1.8)


def three_on_one(stage, her, him, orsen, sylie):
	"""45 to 50.6: low, high, and through the middle; he holds all of them"""
	him.do(45.5, REST, hip=(0, 0, -.16), cst=(10, -12, 0), hed=(-4, 12, 0), rh=(.52, .16, -.30), rw=(.2, .5, .6), lh=(.5, .4, -.3), jaw=(6,), wing=(0, 0, 0), wingmid=(0, 0, 0)).at(45.2, 3.55, .66).at(46.2, 2.62, .50)
	# Orsen, low
	orsen.at(45.1, .28, .98).at(46.2, 1.30, 1.38, 'line').do(45.55, WIDE, rh=(.62, -.20, -.40), rw=(.2, -.9, -.2)).do(46.2, 'blow', cst=(20, 24, 0), hip=(0, .14, -.36), hipr=(8, 16, 0), hed=(-20, -14, 0), jaw=(26,))
	stage.tell(45.85, 'effort', who='orsen', much=1.3)
	him.do(46.16, rh=(.30, .30, -.62), rw=(-.1, .5, -.8), cst=(18, 14, 0), hip=(0, 0, -.26), hed=(0, 4, 0), jaw=(10,))
	stage.clash(46.2, (1.98, .98, .80), much=1.5, what='clash-maul', orsen=((.84, -.40, -.14), .82), skarneth=((-.30, .40, -.86), 1.05))
	# Sylie, high, over the back of him
	sylie.at(45.2, -.72, -1.22).at(46.35, 1.35, -1.55, 'line').at(46.95, 1.95, -.86, 'line').at(47.45, 1.55, -1.75, 'out')
	sylie.up(46.30, 0).up(46.66, 1.30, 'out').up(46.96, .72, 'in').up(47.24, 0, 'in').air(46.32, 47.24)
	sylie.do(46.2, cst=(20, -16, 0), rh=(.46, -.10, -.30), rw=(.4, -.8, .2), hip=(0, .04, -.16)).do(46.62, OVER, wing=(0, 34, 0), jaw=(8,)).do(46.95, 'blow', MEET, cst=(26, 10, 0), jaw=(24,)).do(47.3, hip=(0, -.06, -.26), cst=(6, -10, 0), wing=(0, 0, 0), jaw=(6,))
	stage.tell(46.6, 'effort', who='sylie', much=1.1)
	him.do(46.5, rh=(.50, .20, .10), rw=(.3, .2, .9)).do(46.92, rh=(.36, .22, .84), rw=(-.5, .1, .5), cst=(-10, -18, 0), hed=(-10, -20, 0), hip=(0, 0, -.18), lh=(.62, .30, -.1), jaw=(6,))
	stage.clash(46.95, (2.32, -.28, 2.62), much=1.3, sylie=((.42, .55, .44), .86), skarneth=((-.66, -.52, .38), .72))
	# Ashka, through the middle, with the point
	her.at(46.6, -1.32, .16).at(47.42, 1.18, .30, 'in').do(47.05, BOTH, LOW, rh=(.30, -.10, -.50), rw=(.1, .95, .05), cst=(22, -20, 0), jaw=(8,)).do(47.42, 'blow', rh=(.10, .82, -.20), cst=(26, 6, 0), hip=(0, .20, -.26), hipr=(12, 0, 0), hed=(-18, 0, 0), jaw=(26,))
	stage.tell(47.2, 'effort', who='ashka', much=1.2)
	him.do(47.38, rh=(.20, .52, -.24), rw=(-.6, .3, -.6), cst=(14, 16, 0), hed=(6, -6, 0), hip=(0, -.08, -.20), lh=(.7, .2, -.2), jaw=(8,))
	stage.clash(47.42, (2.02, .36, 1.22), much=1.3, ashka=((.98, .0, -.05), .82), skarneth=((-.46, .10, -.80), .72))
	# and one round for all of them
	him.do(47.72, WIDE, rh=(.86, -.10, .10), jaw=(8,)).turn(47.6, 0).turn(47.86, -20).turn(48.25, 70, 'in').turn(48.7, 0)
	him.do(48.0, 'in', rh=(.40, .80, -.04), rw=(.3, .9, 0), cst=(10, 0, 0), hip=(0, .06, -.24), jaw=(26,)).do(48.22, 'line', ACROSS, cst=(8, 50, 0)).do(48.6, rh=(.30, .40, -.10), rw=(.0, .4, .9), cst=(8, -10, 0), hed=(0, 8, 0), jaw=(8,))
	stage.tell(47.78, 'effort', who='skarneth', much=1.5)
	stage.tell(47.90, 'swing-heavy', who='skarneth', much=1.4)
	her.do(47.86, hip=(0, -.10, -.40), cst=(34, 0, 0), hed=(-20, 0, 0), rh=(.30, .20, -.50), rw=(.5, .5, .2), jaw=(6,)).at(47.6, 1.18, .30).at(48.05, .25, .34, 'out').do(48.4, hip=(0, 0, -.16), cst=(12, -10, 0), hed=(-10, 8, 0))
	sylie.at(47.75, 1.55, -1.75).at(48.15, .95, -2.05, 'out')
	orsen.at(47.0, 1.30, 1.38).at(48.0, 1.42, 1.50).do(46.7, rh=(.30, .20, -.2), rw=(.2, .6, .7), cst=(4, -6, 0), hip=(0, -.06, -.2), jaw=(6,)).do(47.98, cst=(2, 16, 0), hip=(0, -.10, -.28), rh=(.10, .56, .06), rw=(.1, .1, 1), jaw=(14,))
	stage.clash(48.06, (2.0, 1.32, 1.42), much=1.9, what='clash-maul', orsen=((.36, -.10, .92), .55), skarneth=((-.40, .88, -.24), 1.10))
	orsen.at(48.1, 1.42, 1.50).at(48.5, .95, 1.85, 'out').slides(48.08, 48.45)
	# two at once: Orsen from the south, Sylie from the north. His hand is on the one, his blade on the other
	orsen.at(48.85, .95, 1.85).at(49.42, 1.72, 1.30, 'in').do(49.05, OVER, jaw=(10,)).do(49.42, 'blow', MEET, cst=(20, 4, 0), jaw=(28,))
	sylie.at(48.9, .95, -2.05).at(49.42, 1.86, -1.12, 'in').do(48.5, REST, hip=(0, 0, -.16), rh=(.42, .20, -.40), rw=(.4, .7, .1)).do(49.05, HIGH, jaw=(6,)).do(49.42, 'blow', MEET, cst=(18, 8, 0), jaw=(24,))
	stage.tell(49.15, 'effort', who='orsen', much=1.2)
	stage.tell(49.2, 'effort', who='sylie', much=1.2)
	him.do(49.38, rh=(.80, .24, .30), rw=(.1, .5, .8), lh=(.86, .30, .30), cst=(2, 0, 0), hip=(0, 0, -.22), hed=(0, 0, 0), jaw=(18,)).at(49.0, 2.62, .50).at(49.4, 2.70, .20)
	shaft = lambda t: (2.16, .98, 1.92 - .06 * ease(t, 49.5, 50.3) + .012 * math_sin(t * 53))
	stage.clash(49.42, shaft, hold=.95, much=1.2, what='grab', orsen=(lambda t: (.70, -.52, .42), .62))
	him.hand(49.42, 51.18, lambda t: shaft(t) if t < 50.4 else tuple(a + (b - a) * ease(t, 50.4, 51.0) for a, b in zip(shaft(50.4), (2.30, 1.02, .85))), 'l', .16, .25)
	crossed = lambda t: (2.30, -.66, 1.88 + .010 * math_sin(t * 59))
	stage.clash(49.42, crossed, hold=.95, much=1.2, sylie=(lambda t: (.40, .52, .60), .66), skarneth=(lambda t: (-.62, -.36, .56), .60))
	him.do(49.9, hed=(-4, 34, 0), jaw=(10,)).do(50.3, hed=(-4, -34, 0), hip=(0, 0, -.30), jaw=(20,))
	stage.tell(49.6, 'strain', who='skarneth', much=1.4)


def he_hits_back(stage, her, him, orsen, sylie):
	"""50.6 to 57: one into the mud, one out of the air; the third goes under his blade and has his heel"""
	# the blade throws Sylie off; the hand keeps what it holds, and pulls
	sylie.at(50.36, 1.86, -1.12).at(50.85, 1.0, -2.45, 'out').do(50.62, 'out', cst=(-14, 0, 0), hip=(0, -.14, -.16), rh=(.70, .30, .40), rw=(.4, -.3, .8), jaw=(10,)).do(51.1, REST, hip=(0, 0, -.24), cst=(20, -10, 0), jaw=(6,))
	him.do(50.60, 'blow', rh=(.96, .30, .16), rw=(.6, .7, .3), cst=(4, -34, 0), hed=(0, 24, 0), jaw=(26,)).do(51.0, cst=(24, 34, 0), hip=(0, .04, -.34), hed=(10, 20, 0), rh=(.70, -.10, .20), rw=(.4, -.5, .6), jaw=(16,)).turn(50.4, 0).turn(51.0, 30).turn(51.6, 0)
	stage.tell(50.5, 'effort', who='skarneth', much=1.6)
	orsen.at(50.42, 1.72, 1.30).at(51.05, 2.62, 1.62, 'in').at(51.45, 3.35, 2.02, 'out')
	orsen.do(50.75, 'in', cst=(38, 0, 0), spn=(14, 0, 0), hip=(0, .20, -.16), hipr=(24, 0, 0), hed=(-20, 0, 0), jaw=(20,), rh=(.20, .80, .10))
	orsen.do(51.10, 'in', kneeling(dict(LYING)), hipr=(80, 0, 0), hip=(0, .10, -.70), cst=(10, 0, 0), spn=(0, 0, 0), hed=(-24, 10, 0), rh=(.60, .10, .80), lh=(.70, .20, .60), rleg=(1, 10, 6, 30), lleg=(1, 4, 10, 40), rw=(.2, .5, .1), jaw=(16,), grip=(0,))
	orsen.do(51.45, hipr=(88, 0, 0), hip=(0, .10, -.72), hed=(-10, 30, 0), rleg=(1, 4, 6, 6), lleg=(1, 4, 10, 10), jaw=(6,)).still(50.9, 54.6)
	stage.tell(51.08, 'fall', (3.0, 1.8, .1), 2.0, who='orsen')
	stage.tell(51.1, 'hurt', who='orsen', much=1.2)
	stage.tell(51.12, 'slide', who='orsen', long=.4)
	# Sylie, from high up. He does not even look: the back of the fist
	sylie.at(51.35, 1.0, -2.45).at(51.95, 1.9, -.95, 'line').at(52.05, 1.92, -.92).at(52.75, .20, -3.15, 'line').at(53.35, -.55, -3.95, 'out')
	sylie.up(51.38, 0).up(51.75, 1.40, 'out').up(52.02, 1.10, 'in').up(52.22, 1.25, 'out').up(52.74, 0, 'in').air(51.40, 52.74)
	sylie.do(51.72, OVER, wing=(0, 40, 0), jaw=(20,))
	him.do(51.72, cst=(10, 40, 0), rh=(-.2, .62, .16), rw=(-.7, -.2, .6), hed=(0, -8, 0), hip=(0, 0, -.2), jaw=(10,)).do(52.04, 'blow', cst=(-6, -46, 0), rh=(.90, .36, .42), rw=(.7, -.3, .6), hed=(-6, -10, 0), jaw=(28,)).at(51.0, 2.70, .20).at(52.0, 2.66, .10)
	stage.tell(51.8, 'effort', who='skarneth', much=1.4)
	stage.tell(51.7, 'effort', who='sylie', much=1.2)
	stage.tell(52.03, 'punch', stage.over('sylie', 52.03, 'chest', (0, -.1, .2)), 1.8, who='sylie', way=[-.7, -.6, .5])
	stage.tell(52.06, 'hurt', who='sylie', much=1.5)
	sylie.jolt(52.03, 2.2, -1)
	sylie.do(52.17, 'out', SOFT, hipr=(-40, 0, 30), hip=(0, 0, -.1), cst=(20, 30, 0), hed=(16, 20, 0), rh=(.86, .40, .30), lh=(.80, .50, .30), rleg=(1, 50, 10, 40), lleg=(1, 30, 10, 60), jaw=(26,), wing=(0, -30, 0))
	sylie.do(52.74, 'in', hipr=(-88, 0, 120), hip=(0, .02, -.88), cst=(12, 0, 0), rh=(.80, .10, .50), lh=(.8, .1, .3), rleg=(1, 20, 10, 30), lleg=(1, 30, 10, 30), jaw=(12,), wing=(0, 20, 0))
	sylie.do(53.35, hipr=(-89, 0, 190), rleg=(1, 6, 8, 16), lleg=(1, 14, 12, 30), hed=(-10, 10, 0), jaw=(6,)).still(52.74, 55.4)
	stage.tell(52.75, 'fall', (.2, -3.15, .1), 1.5, who='sylie')
	stage.tell(52.8, 'skulls', (.1, -3.2, .1), 1.2)
	# she runs; he sets his feet; she is on the ground before the blade is there
	her.at(48.05, .25, .34).at(50.2, -.60, .60).at(52.45, -2.20, .80).at(53.48, 1.25, .62, 'in').at(54.05, 3.05, 1.02, 'line').at(54.6, 4.25, 1.30, 'out')
	her.do(50.4, hed=(-8, 0, 0), hip=(0, 0, -.14)).do(52.3, cst=(18, -10, 0), hip=(0, 0, -.22), rh=(.40, .02, -.50), rw=(.3, -.7, .1), hed=(-14, 8, 0), jaw=(10,)).do(53.3, RUN, jaw=(16,))
	stage.tell(53.1, 'effort', who='ashka', much=1.3)
	her.slides(53.52, 54.65).faces(54.35, 'skarneth')
	her.do(53.62, 'in', hip=(0, .02, -.66), hipr=(-34, -14, 0), cst=(-14, -20, 0), spn=(-4, 0, 0), hed=(34, 14, 0), rleg=(1, 74, 10, 96), lleg=(1, 78, 6, 8), rh=(.80, .10, .02), rw=(.75, .10, .1), lh=(.70, -.40, -.30), grip=(0,), jaw=(20,))
	her.do(54.05, hip=(0, .02, -.68), cst=(-6, -6, 0), rh=(.92, .16, -.06), rw=(.9, .2, -.05), jaw=(28,))
	him.faces(52.5, 'ashka').do(52.75, REST, hip=(0, 0, -.16), cst=(4, 0, 0), jaw=(6,), rh=(.5, .1, -.3), rw=(.3, .5, .7), wing=(0, 0, 0)).do(53.35, WIDE, rh=(.86, -.16, .10), jaw=(10,)).do(53.80, 'blow', rh=(.10, .90, -.36), rw=(-.5, .86, -.20), cst=(26, 14, 0), hip=(0, .14, -.24), hed=(6, -6, 0), jaw=(28,)).do(54.0, 'line', ACROSS, cst=(20, 60, 0))
	stage.tell(53.55, 'effort', who='skarneth', much=1.5)
	stage.tell(53.66, 'swing-heavy', who='skarneth', much=1.5)
	stage.tell(53.55, 'slide', who='ashka', long=1.1, much=1.3)
	stage.tell(53.97, 'cut', stage.over('skarneth', 53.97, 'foot.r', (0, .08, .12)), 1.8, who='skarneth', way=[.3, .5, .8])
	stage.tell(54.0, 'hurt', who='skarneth', much=1.7)
	# it does not hold him any more
	him.jolt(53.98, 1.6, -1).still(54.1, 55.7)
	him.faces(54.4, (2.9, 3.0))
	him.do(54.42, 'in', kneeling(ONE_KNEE), hip=(0, .04, -.56), cst=(30, 0, 8), spn=(10, 0, 0), hed=(-20, 0, 0), rh=(.5, .4, -.6), rw=(.05, .2, 1), lh=(.6, .3, -.5), rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), jaw=(34,), wing=(0, 44, 0))
	stage.tell(54.42, 'fall', (2.7, .3, .1), 1.4, who='skarneth')
	him.do(55.2, hed=(10, 0, 0), jaw=(8,), wing=(0, 10, 0)).faces(55.6, 'orsen').do(55.95, STAND, hip=(.05, 0, -.14), hipr=(4, 0, -6), cst=(14, -8, 4), hed=(-4, 6, 0), rh=(.5, .16, -.4), rw=(.3, .5, .7), jaw=(10,), wing=(0, 0, 0))
	stage.tell(55.3, 'growl', who='skarneth', much=1.3)
	# she is up again behind him, and goes round
	her.do(54.9, hip=(0, .02, -.40), hipr=(4, 0, 0), cst=(20, -10, 0), spn=(4, 0, 0), hed=(-20, 0, 0), rleg=(0, 74, 10, 96), lleg=(0, 78, 6, 8), rh=(.5, .1, -.4), rw=(.4, .5, .4), lh=(.3, .5, -.4), jaw=(12,)).do(55.4, BOTH, REST, hip=(0, 0, -.16), cst=(16, -8, 0), jaw=(10,))
	her.at(55.0, 4.25, 1.30).at(56.4, 2.95, 2.75).at(57.6, .95, 1.55).at(58.3, .75, .85)


def the_turn(stage, her, him, orsen, sylie):
	"""54.6 to 61: a blow from below takes his horn; two feet in the chest; three blades at once, and he goes back on his heels"""
	orsen.do(53.6, hed=(-20, -10, 0)).do(54.5, hipr=(60, 0, 0), hip=(0, .06, -.60), cst=(4, 0, 0), rh=(.5, .3, .5), lh=(.5, .3, .6), rleg=(1, 40, 14, 70), lleg=(1, 6, 10, 30), jaw=(10,)).do(55.1, kneeling(ONE_KNEE), BOTH, hipr=(8, 0, 0), hip=(0, .04, -.54), cst=(24, -10, 0), hed=(-20, 8, 0), rh=(.40, .10, -.60), rw=(.3, -.6, -.4), lh=None, rleg=(0, 40, 14, 70), lleg=(0, 6, 10, 30), jaw=(8,)).still(54.6, 55.5)
	orsen.at(54.6, 3.35, 2.02).at(56.1, 2.72, 1.52).at(56.62, 2.55, 1.16, 'in')
	orsen.do(55.9, STAND, LOW, rh=(.44, -.26, -.76), rw=(.3, -.8, -.4), hip=(0, 0, -.34), jaw=(8,)).do(56.62, 'blow', RISING, rh=(.24, .62, .72), rw=(.1, .3, .95), cst=(-16, 10, 0), hip=(0, .20, .04), jaw=(36,)).do(57.0, rh=(.10, .20, .95), rw=(0, -.7, .6), jaw=(16,))
	stage.tell(56.3, 'effort', who='orsen', much=1.8)
	stage.tell(56.46, 'maul-swing', who='orsen', much=1.3)
	stage.tell(56.60, 'horn', stage.over('skarneth', 56.60, 'head', (.1, -.05, .3)), 2.2, who='skarneth', way=[.2, -.6, 1])
	stage.tell(56.64, 'hurt', who='skarneth', much=1.8)
	him.do(56.4, rh=(.7, .1, .1), rw=(.4, -.3, .8), cst=(18, -12, 0), jaw=(16,), hip=(0, .08, -.2)).jolt(56.61, 2.4, 1)
	him.do(56.80, 'out', hed=(-44, -24, 16), cst=(-26, -10, 8), spn=(-12, 0, 0), hip=(0, -.16, .0), hipr=(-10, 0, 0), rh=(.84, .10, .30), lh=(.8, .3, .4), jaw=(34,), wing=(0, 50, 0)).at(56.6, 2.66, .10).at(57.1, 2.95, -.25, 'out')
	him.do(57.35, hed=(6, 0, 8), cst=(10, 0, 6), spn=(0, 0, 0), hip=(0, 0, -.14), hipr=(4, 0, 0), jaw=(12,), rh=(.6, .1, -.4), rw=(.4, .5, .3), wing=(0, 10, 0))
	# Sylie up, two steps, and all of her in his chest
	sylie.do(54.4, hed=(-24, 0, 0), cst=(-10, 0, 0)).do(55.3, kneeling(ONE_KNEE), hipr=(6, 0, 360), hip=(0, .04, -.55), cst=(26, 0, 0), hed=(-20, 0, 0), rh=(.4, .2, -.7), rw=(.4, .5, -.6), rleg=(0, 6, 8, 16), lleg=(0, 14, 12, 30), rknee=(0, 0, 0, 0), lknee=(0, 0, 0, 0), wing=(0, 0, 0)).do(55.8, STAND, LOOSE, hipr=(4, 0, 360), hip=(0, 0, -.2), cst=(18, -8, 0), hed=(-12, 0, 0), rh=(.5, -.1, -.4), rw=(.4, -.7, .1)).same(55.8, hipr=(4, 0, 0))
	sylie.at(55.7, -.55, -3.95).at(57.2, .95, -1.35, 'line').at(57.72, 2.02, -.48, 'line').at(58.25, 1.25, -1.05, 'out').faces(55.7, 'skarneth')
	sylie.up(57.18, 0).up(57.55, 1.05, 'out').up(57.74, .86, 'line').up(57.95, 1.05, 'out').up(58.26, 0, 'in').air(57.20, 58.26)
	sylie.do(57.5, hipr=(-18, 0, 0), cst=(16, 0, 0), rleg=(1, 96, 6, 120), lleg=(1, 92, 6, 118), rh=(.76, .10, .30), rw=(.6, -.3, .7), lh=(.8, .1, .3), wing=(0, 40, 0), jaw=(16,)).do(57.72, 'blow', hipr=(-42, 0, 0), rleg=(1, 84, 5, 4), lleg=(1, 80, 5, 4), jaw=(28,), wing=(0, -20, 0))
	sylie.do(58.0, hipr=(-16, 0, 0), rleg=(1, 60, 5, 70), lleg=(1, 56, 5, 60), wing=(0, 40, 0)).do(58.28, hipr=(8, 0, 0), rleg=(0, 40, 5, 60), lleg=(0, 40, 5, 60), hip=(0, 0, -.40), cst=(26, 0, 0), hed=(-20, 0, 0), rh=(.5, -.1, -.2), rw=(.4, -.8, .2), wing=(0, 0, 0), jaw=(8,))
	stage.tell(57.4, 'effort', who='sylie', much=1.4)
	stage.tell(57.71, 'punch', stage.over('skarneth', 57.71, 'chest', (0, -.2, .1)), 1.8, who='skarneth', way=[.8, .3, .2])
	him.faces(57.0, 'sylie').jolt(57.72, 2.2).at(57.70, 2.95, -.25).at(58.2, 3.62, .12, 'out').slides(57.72, 58.15)
	him.do(57.92, 'out', cst=(28, 0, 0), spn=(14, 0, 0), hip=(0, -.22, -.18), hed=(-16, 0, 0), jaw=(24,), lh=(.7, .6, .2), rh=(.7, .5, .1), wing=(0, 30, 0)).do(58.45, hip=(0, -.04, -.2), cst=(12, 0, 0), spn=(4, 0, 0), hed=(-4, 0, 0), rh=(.24, .46, .10), rw=(-.8, .2, .5), lh=(.3, .6, .2), jaw=(10,), wing=(0, 0, 0))
	# all three
	him.faces(58.2, 'ashka')
	orsen.at(57.4, 2.55, 1.16).at(58.0, 1.55, 1.62).at(58.92, 2.15, 1.02, 'in').do(58.55, OVER, jaw=(12,)).do(58.92, 'blow', MEET, cst=(22, 6, 0), jaw=(34,))
	sylie.at(58.45, 1.25, -1.05).at(58.92, 2.20, -.62, 'in').do(58.6, HIGH, jaw=(8,)).do(58.92, 'blow', MEET, cst=(20, 8, 0), jaw=(28,))
	her.at(58.4, .75, .85).at(58.92, 1.92, .22, 'in').do(58.55, BOTH, OVER, jaw=(14,)).do(58.92, 'blow', MEET, cst=(22, 6, 0), jaw=(34,))
	stage.tell(58.62, 'effort', who='orsen', much=1.6)
	stage.tell(58.64, 'effort', who='ashka', much=1.6)
	stage.tell(58.66, 'effort', who='sylie', much=1.4)
	him.do(58.9, lh=(.30, .70, .30), cst=(0, 0, 0), hip=(0, -.10, -.26), hed=(0, 0, 0), jaw=(22,))
	along = lambda t: ease(t, 59.05, 60.7) * 2.9
	met = lambda t: (2.86 + along(t), .22 + .008 * math_sin(t * 57), 1.86 - .10 * ease(t, 58.95, 59.4))
	side = lambda dy: (lambda t: (met(t)[0] - .05, met(t)[1] + dy, met(t)[2] - .04))
	stage.clash(58.92, met, hold=2.0, much=2.0, into=.12, out=.2, what='clash-huge', ashka=(lambda t: (.70, 0, .62), .78), skarneth=(lambda t: (-.10, -.92, .30), .46))
	stage.clash(58.92, side(.42), hold=2.0, much=1.6, into=.12, out=.2, what='clash-maul', orsen=(lambda t: (.72, -.36, .50), .66))
	stage.clash(58.92, side(-.40), hold=2.0, much=1.6, into=.12, out=.2, sylie=(lambda t: (.62, .42, .56), .72))
	# (the flat of his other hand is behind the blade)
	him.hand(58.92, 60.9, lambda t: tuple(a + b for a, b in zip(met(t), (.06, .52, -.16))), 'l', .14, .2)
	for who, a, south, far in ((him, 3.62, .12, 0), (her, 1.92, .22, 0), (orsen, 2.15, 1.02, 0), (sylie, 2.20, -.62, 0)):
		who.at(59.05, a + (.08 if who is him else 0), south).at(60.7, a + 2.9 + (.1 if who is him else 0), south)
	him.slides(59.0, 60.7)
	him.do(59.4, cst=(8, 0, 0), hip=(0, .10, -.36), hipr=(10, 0, 0), hed=(-6, 0, 0), jaw=(16,)).do(60.6, hip=(0, .08, -.44), cst=(12, 0, 0), jaw=(28,))
	for who in (her, orsen, sylie): who.do(59.5, hip=(0, .18, -.24), hipr=(14, 0, 0), jaw=(12,)).do(60.4, hip=(0, .20, -.20), jaw=(30,))
	stage.tell(59.05, 'slide', who='skarneth', long=1.65, much=1.8)
	stage.tell(59.4, 'strain', who='skarneth', much=1.5)
	stage.tell(59.9, 'strain', who='ashka', much=1.2)


def step_by_step(stage, her, him, orsen, sylie):
	"""61 to 70.5: a blow to each step, until the ground begins to fall behind him"""
	him.at(60.95, 6.62, .12).at(61.3, 7.0, .14, 'out').do(61.2, 'out', cst=(-10, -10, 0), hip=(0, -.12, -.2), hipr=(0, 0, 0), rh=(.70, .20, .30), rw=(.3, -.2, .9), lh=(.7, .3, .1), jaw=(18,))
	blows = [
		# second, who, from where, where it is met (from his own place), how he takes it
		(61.95, orsen, OVER, (-.95, .30, 1.98), (.60, -.30, .55), .74, (-.40, .72, .30), .66, 'clash-maul', 1.6),
		(62.85, her, HIGH_LEFT, (-1.0, .10, 1.62), (.92, -.30, .20), .92, (-.16, -.10, .95), .40, 'clash-fire', 1.3),
		(63.55, sylie, WIDE, (-.92, -.34, 1.46), (.86, .30, .10), .90, (-.40, -.30, -.70), .72, 'clash', 1.2),
		(64.55, orsen, WIDE, (-.95, .36, 1.30), (.90, -.32, .10), .78, (-.30, .30, -.86), .70, 'clash-maul', 1.8),
		(65.35, her, OVER, (-.96, .08, 2.02), (.70, 0, .60), .84, (-.30, -.80, .36), .46, 'clash-fire', 1.5),
		(66.05, sylie, HIGH_LEFT, (-.94, -.34, 1.70), (.84, .36, .22), .92, (-.20, -.36, .86), .56, 'clash', 1.2),
		(67.05, orsen, OVER, (-.95, .20, 1.92), (.66, -.22, .55), .74, (-.34, .80, .26), .64, 'clash-maul', 2.2),
	]
	names = {id(her): 'ashka', id(orsen): 'orsen', id(sylie): 'sylie'}
	place, south = 7.0, {id(her): .20, id(orsen): 1.05, id(sylie): -.86}
	for i, (t, who, wind, off, way, far, his, his_far, what, much) in enumerate(blows):
		at = (place + off[0], .14 + off[1], off[2])
		front = place - 1.86 if who is not orsen else place - 1.78
		who.at(t - .48, front - .85, south[id(who)] * (.9 if who is her else 1)).at(t, front, south[id(who)] * .75, 'in')
		who.do(t - .36, BOTH if who is not sylie else {}, wind, jaw=(10,)).do(t, 'blow', MEET, cst=(18, 6, 0), jaw=(30,)).do(t + .34, hip=(0, 0, -.2), cst=(12, -6, 0), hed=(-8, 4, 0), rh=(.40, .24, -.20), rw=(.4, .4, .7), jaw=(10,))
		stage.tell(t - .24, 'effort', who=names[id(who)], much=.8 + much * .4)
		him.do(t - .04, cst=(0, (i % 2) * 14 - 7, 0), hip=(0, -.10, -.20 - i * .012), hed=(0, 0, 0), jaw=(16,), lh=(.6, .4, -.1), rh=(.30, .46, .1), rw=(-.2, .3, .8))
		stage.clash(t, at, much=much, what=what, **{names[id(who)]: (way, far), 'skarneth': (his, his_far)})
		step = .16 + much * .10
		him.at(t + .03, place, .14).at(t + .40, place + step, .14, 'out').slides(t + .02, t + .30 if what == 'clash-maul' else t + .03)
		him.do(t + .22, 'out', cst=(-8 - much * 3, 0, 0), hip=(0, -.16, -.16), jaw=(20,), wing=(0, 24, 0)).do(t + .5, wing=(0, 0, 0))
		if i in (1, 3, 5): stage.tell(t + .10, 'effort', who='skarneth', much=.9)
		place += step
	# the last of it: she, across the arm he holds up
	her.at(67.35, place - 2.7, .20).at(67.85, place - 1.70, .16, 'in').do(67.5, WIDE, jaw=(12,)).do(67.85, 'blow', ACROSS, cst=(10, 30, 0), hip=(0, .16, -.16), jaw=(36,)).do(68.3, ACROSS, cst=(8, 54, 0), jaw=(14,))
	stage.tell(67.62, 'scream', who='ashka', much=1.4)
	stage.tell(67.74, 'swing-light', who='ashka', much=1.5)
	stage.tell(67.83, 'cut', stage.over('skarneth', 67.83, 'chest', (0, -.2, .08)), 2.0, who='skarneth', way=[-.4, .5, .8])
	stage.tell(67.86, 'hurt', who='skarneth', much=1.6)
	him.jolt(67.84, 2.4, -1).at(67.8, place, .14).at(68.5, place + 1.05, .14, 'out').slides(67.86, 68.4)
	him.do(68.05, 'out', cst=(-20, -24, 0), hed=(-20, -10, 0), hip=(0, -.10, -.10), rh=(.8, .1, .1), rw=(.5, -.3, .6), lh=(.8, .2, .2), jaw=(30,), wing=(0, 50, 0))
	return place + 1.05


def he_laughs(stage, her, him, orsen, sylie, edge):
	"""68.5 to 100: bent, bleeding, his shoulders shake. What stands behind him; what stands behind them; face to face"""
	him.do(68.75, cst=(40, 0, 0), spn=(16, 0, 0), hip=(0, .04, -.30), hipr=(10, 0, 0), hed=(30, 0, 0), rh=(.34, .40, -.80), rw=(.05, .3, -1), lh=(.24, .46, -.70), jaw=(8,), wing=(0, 26, 0), smile=(0, 0, 0), tired=(1.0,))
	for who, x, y in ((her, 2.55, .10), (orsen, 3.05, .95), (sylie, 2.95, -.80)): who.at(68.6, *who.where.at(68.6)).at(70.4, edge - x, y)
	guard = dict(hip=(0, 0, -.18), cst=(14, -10, 0), hed=(-10, 10, 0), rh=(.36, .28, -.30), rw=(.35, .6, .55), jaw=(8,), tired=(1.0,))
	for who in (her, orsen, sylie): who.do(69.8, REST, guard)
	# (one breath; one more; they are not breaths)
	him.do(70.6, cst=(42, 0, 0), hed=(32, 0, 0))
	beats = [70.9, 71.3, 71.65, 71.95, 72.22, 72.46, 72.7, 72.94, 73.2, 73.5]
	for i, t in enumerate(beats):
		k = i / len(beats)
		him.do(t, cst=(42 - 26 * k - 4, 0, 0), rsh=(0, 5 + 5 * k), lsh=(0, 5 + 5 * k), hed=(30 - 44 * k, 0, 0), smile=(6 + 16 * k, 0, 0), jaw=(6 + 14 * k,)).do(t + .11, cst=(42 - 26 * k + 3, 0, 0), rsh=(0, 0), lsh=(0, 0), jaw=(2 + 6 * k,))
	stage.tell(70.9, 'laugh-low', who='skarneth', much=.8)
	him.do(74.3, 'soft', STAND, hip=(0, 0, .0), cst=(-14, 0, 0), spn=(-6, 0, 0), hipr=(0, 0, 0), hed=(-26, 0, 0), jaw=(30,), rh=(.92, .20, -.50), rw=(.7, .3, -.5), lh=(.92, .30, -.44), wing=(0, -58, 0), wingmid=(0, -26, 0), smile=(22, 0, 0))
	stage.tell(74.1, 'laugh', who='skarneth', much=1.8)
	for i in range(9): him.do(74.55 + i * .30, cst=(-18, 0, 0), jaw=(34,), rsh=(0, 9), lsh=(0, 9)).do(74.70 + i * .30, cst=(-9, 0, 0), jaw=(18,), rsh=(0, 0), lsh=(0, 0))
	# they have seen what comes; none of them goes back
	her.do(75.0, guard).do(75.8, hed=(-14, -6, 0), cst=(8, -10, 0), hip=(0, 0, -.12), jaw=(4,)).do(77.4, hed=(-8, 8, 0), jaw=(0,))
	orsen.do(75.2, guard).do(76.0, hed=(-6, -20, 0), cst=(8, -14, 0), jaw=(2,)).do(77.8, hed=(-8, 8, 0), rh=(.40, .20, -.46), rw=(.3, .7, .4))
	sylie.do(75.1, guard).do(76.1, hed=(-10, 26, 0), wing=(0, 16, 0), jaw=(2,)).do(77.6, hed=(-8, 8, 0), wing=(0, -20, 0))
	him.do(78.2, cst=(2, 0, 0), spn=(0, 0, 0), hed=(10, 0, 0), jaw=(4,), smile=(16, 0, 0), wing=(0, -20, 0), wingmid=(0, 0, 0), rh=(.62, .10, -.74), rw=(.4, .5, -.7), lh=(.5, .2, -.8))
	# the ground: horns behind them. They do not turn round; she does, a little, and knows
	her.do(82.4, hed=(-8, 8, 0)).do(83.0, hed=(-4, 62, 0), cst=(8, 6, 0)).do(84.4, hed=(-4, 62, 0), cst=(8, 6, 0)).do(85.2, hed=(-10, 8, 0), cst=(10, -8, 0), smile=(6, 0, 0))
	him.do(82.8, smile=(16, 0, 0), hed=(10, 0, 0)).do(84.2, smile=(0, 0, 0), hed=(0, 8, 0), cst=(-2, 0, 0)).do(86.0, hed=(12, 0, 0))
	# and now face to face: an arm's length between them, room for a blade
	him.at(87.0, edge, .14).at(90.6, edge - .78, .02)
	her.at(87.2, edge - 2.95, .10).at(90.4, edge - 2.62, .0)
	orsen.at(87.2, edge - 3.45, .95).at(90.6, edge - 3.2, .50)
	sylie.at(87.2, edge - 3.35, -.80).at(88.6, edge - 4.05, .10).at(90.8, edge - 3.76, 1.02)
	him.do(90.8, cst=(15, 24, 0), spn=(11, 0, 0), hip=(0, .06, -.14), hipr=(6, 0, 0), hed=(-4, -24, 0), jaw=(6,), smile=(6, 0, 0), rh=(.62, -.10, -.76), rw=(.3, -.5, -.6), lh=(.5, .2, -.7), wing=(0, 40, 0))
	her.do(90.6, hip=(0, .04, -.05), cst=(8, 0, 0), hed=(-20, 0, 0), rh=(.44, -.06, -.74), rw=(.3, -.5, -.6), jaw=(2,), smile=(0, 0, 0), grip=(0,), lh=(.3, .1, -.86))
	orsen.do(90.8, hip=(0, .04, -.04), cst=(8, 0, 0), hed=(-14, 0, 0), rh=(.44, -.04, -.70), rw=(.3, -.5, -.6), jaw=(2,), grip=(0,), lh=(.3, .1, -.86))
	sylie.do(91.0, hip=(0, .04, -.03), cst=(6, 0, 0), hed=(-16, 0, 0), rh=(.44, -.04, -.76), rw=(.3, -.5, -.6), jaw=(1,), wing=(0, 10, 0))
	him.do(94.0, jaw=(4,), smile=(6, 0, 0)).do(95.6, cst=(20, 24, 0), jaw=(16,), smile=(16, 0, 0)).do(97.4, jaw=(8,), smile=(12, 0, 0))
	her.do(94.6, cst=(8, 0, 0), hed=(-20, 0, 0), jaw=(2,)).do(96.4, cst=(14, 0, 0), hed=(-24, 0, 0), jaw=(7,)).do(97.8, jaw=(4,))
	stage.tell(95.4, 'growl', who='skarneth', much=1.0)
	# (nobody strikes: it ends on their eyes)
	him.do(99.0, jaw=(5,), smile=(14, 0, 0))
	her.do(99.0, cst=(15, 0, 0), hed=(-25, 0, 0), jaw=(2,))


def together(stage, *four):
	for part in (stopped, three_on_one, he_hits_back, the_turn): part(stage, *four)
	he_laughs(stage, *four, step_by_step(stage, *four))


# ================================================================ the whole of it
LONG = 99.0
# how far from the fist the point of each one's weapon is, in the rig's metres
BLADES = dict(ashka=1.35, skarneth=1.75, orsen=.95, sylie=1.35)
CLIPS = [('Duel_Alone', 0, 38.0, ('ashka', 'skarneth')), ('Duel_Three', 38.0, 68.5, ('ashka', 'skarneth', 'orsen', 'sylie')), ('Duel_Faces', 68.5, 99.0, ('ashka', 'skarneth', 'orsen', 'sylie')), ('Duel_Come', 36.2, 38.0, ('orsen',))]


def halves(): return [(part, None, ('ashka', 'skarneth')) for part in ALONE] + [(together, None, ('ashka', 'skarneth', 'orsen', 'sylie'))]
